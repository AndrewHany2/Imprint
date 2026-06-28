// Pure decision/orchestration core for "apply a profile across a session".
//
// This holds ALL the branching logic — threshold fallback, recipe-offset math,
// training, per-image prediction, NaN/undecodable guards — with NO I/O. The DB
// reads and writes live in the IPC wrapper (electron/ipc/edit.ts); here we take
// already-fetched rows and an injected `extractFeatures`, and return a write
// plan. That keeps this fully unit-testable under vitest (no better-sqlite3, no
// electron, no real images required).

import { recipeFor } from '../presets'
import { HSL_KEYS, type ProfileRecord, type EditAdjustment } from '../types'
import {
  MIN_EXAMPLES,
  DEVELOP_SLIDERS,
  trainSliderModel,
  predictSliders,
  meanHsl,
  type TrainingExample,
} from './profileModel'

// Every develop slider written to edit_adjustments: the 13 predicted sliders
// followed by the 24 HSL keys (set to the profile mean, not predicted).
export const SLIDER_COLS = [...DEVELOP_SLIDERS, ...HSL_KEYS] as const

export type ExampleRow = EditAdjustment & { thumbnail_path: string }
export interface SessionImage {
  id: number
  file_path: string
  thumbnail_path: string | null
}

export interface ProfileWrite {
  imageId: number
  source: 'learned' | 'recipe'
  settings: Record<string, number>
}

export interface ApplyProfilePlan {
  mode: 'learned' | 'recipe'
  trainedFrom: number
  needed: number
  applied: number
  writes: ProfileWrite[]
}

export interface ApplyProfileInput {
  profile: ProfileRecord | undefined
  exampleRows: ExampleRow[]
  sessionImages: SessionImage[]
  extractFeatures: (path: string) => Promise<number[]>
  // Called with the running count of images whose features have been extracted.
  onProgress?: (done: number, total: number) => void
  concurrency?: number
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Run fn over items with at most `limit` in flight; preserves input order.
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (true) {
      const i = next++
      if (i >= items.length) return
      out[i] = await fn(items[i], i)
    }
  }
  const n = Math.max(1, Math.min(limit, items.length))
  await Promise.all(Array.from({ length: n }, () => worker()))
  return out
}

// The base recipe with the profile's wizard offsets layered on (temperature in
// Kelvin, tint/exposure on their slider scales). HSL stays 0 here.
export function recipeSettingsFor(profile: ProfileRecord): Record<string, number> {
  const avg = (a: number, b: number, c: number) => (a + b + c) / 3
  const tempOffset = avg(profile.temperature_1, profile.temperature_2, profile.temperature_3) * 20
  const tintOffset = avg(profile.tint_1, profile.tint_2, profile.tint_3) * 0.5
  const expOffset = (avg(profile.exposure_1, profile.exposure_2, profile.exposure_3) / 100) * 2
  const recipe = recipeFor(profile.base_preset)
  const settings: Record<string, number> = {}
  for (const c of SLIDER_COLS) settings[c] = 0
  Object.assign(settings, recipe)
  settings.temperature = clamp(recipe.temperature + tempOffset, 2000, 12000)
  settings.tint = clamp(recipe.tint + tintOffset, -100, 100)
  settings.exposure = clamp(recipe.exposure + expOffset, -5, 5)
  return settings
}

// Fill a complete SLIDER_COLS settings row, falling back to recipe then 0.
function fullSettings(
  predicted: Record<string, number>,
  recipeSettings: Record<string, number>
): Record<string, number> {
  const settings: Record<string, number> = {}
  for (const c of SLIDER_COLS) settings[c] = predicted[c] ?? recipeSettings[c] ?? 0
  return settings
}

export async function planProfileApply(input: ApplyProfileInput): Promise<ApplyProfilePlan> {
  const { profile, exampleRows, sessionImages, extractFeatures, onProgress } = input
  const concurrency = input.concurrency ?? 8

  if (!profile) {
    return { mode: 'recipe', trainedFrom: 0, needed: MIN_EXAMPLES, applied: 0, writes: [] }
  }

  const recipeSettings = recipeSettingsFor(profile)
  const needed = Math.max(0, MIN_EXAMPLES - exampleRows.length)

  // Write the same recipe settings to every session image.
  const recipePlan = (trainedFrom: number, neededCount: number): ApplyProfilePlan => {
    const writes: ProfileWrite[] = sessionImages.map((img) => ({
      imageId: img.id,
      source: 'recipe',
      settings: recipeSettings,
    }))
    return { mode: 'recipe', trainedFrom, needed: neededCount, applied: writes.length, writes }
  }

  // Below threshold → existing recipe path.
  if (exampleRows.length < MIN_EXAMPLES) {
    return recipePlan(exampleRows.length, needed)
  }

  // In-run feature cache: a training image that also appears in the session is
  // decoded only once. Keyed by source (thumbnail) path.
  const featureCache = new Map<string, number[]>()
  const extract = async (src: string): Promise<number[]> => {
    const cached = featureCache.get(src)
    if (cached) return cached
    const features = await extractFeatures(src)
    featureCache.set(src, features)
    return features
  }

  // Build training data from the example thumbnails — extract in parallel.
  const exampleFeatures = await mapWithConcurrency(exampleRows, concurrency, (row) =>
    extract(row.thumbnail_path)
  )
  const examples: TrainingExample[] = []
  const hslExamples: { hsl: Record<string, number> }[] = []
  for (let i = 0; i < exampleRows.length; i++) {
    const row = exampleRows[i] as unknown as Record<string, number>
    const sliders: Record<string, number> = {}
    for (const k of DEVELOP_SLIDERS) sliders[k] = row[k] ?? 0
    examples.push({ features: exampleFeatures[i], sliders })
    const hsl: Record<string, number> = {}
    for (const k of HSL_KEYS) hsl[k] = row[k] ?? 0
    hslExamples.push({ hsl })
  }

  let model
  try {
    model = trainSliderModel(examples)
  } catch {
    // Degenerate training data — fall back to the recipe for the whole batch.
    return recipePlan(exampleRows.length, 0)
  }
  const hslMean = meanHsl(hslExamples)

  // Empty session: never claim a learned success on 0 photos.
  if (sessionImages.length === 0) {
    return { mode: 'recipe', trainedFrom: exampleRows.length, needed: 0, applied: 0, writes: [] }
  }

  const total = sessionImages.length
  let done = 0
  const writes = await mapWithConcurrency(sessionImages, concurrency, async (img) => {
    let predicted: Record<string, number>
    // Never feed raw originals to sharp: only extract when a thumbnail exists.
    // Images without a thumbnail get the recipe fallback directly (a 45MP RAW
    // decode is huge and sharp can't decode most RAW anyway). On any fallback we
    // still merge the learned hslMean — the color "look" is a constant, so a
    // single bad frame must not drop it.
    if (img.thumbnail_path == null) {
      predicted = { ...recipeSettings, ...hslMean }
    } else {
      const features = await extract(img.thumbnail_path)
      if (features.some((n) => !Number.isFinite(n)) || features.every((n) => n === 0)) {
        predicted = { ...recipeSettings, ...hslMean }
      } else {
        predicted = { ...predictSliders(model, features), ...hslMean }
      }
    }
    done++
    onProgress?.(done, total)
    return { imageId: img.id, source: 'learned' as const, settings: fullSettings(predicted, recipeSettings) }
  })

  return { mode: 'learned', trainedFrom: exampleRows.length, needed: 0, applied: writes.length, writes }
}
