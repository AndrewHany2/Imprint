import { ipcMain, BrowserWindow } from 'electron'
import os from 'node:os'
import { getDb } from '../db'
import { HSL_KEYS, type EditAdjustment, type ProfileRecord } from '../types'
import { recipeFor } from '../presets'
import { extractFeatures } from '../ai/features'
import {
  MIN_EXAMPLES,
  DEVELOP_SLIDERS,
  trainSliderModel,
  predictSliders,
  meanHsl,
  type TrainingExample,
} from '../ai/profileModel'

const NEUTRAL_TEMPERATURE = 5500

// Run fn over items with at most `limit` in flight; preserves input order.
async function mapWithConcurrency<T, R>(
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

const EXTRACT_CONCURRENCY = Math.max(4, Math.min(os.cpus().length, 8))

const SLIDER_COLS = [
  'temperature',
  'tint',
  'exposure',
  'contrast',
  'highlights',
  'shadows',
  'whites',
  'blacks',
  'texture',
  'clarity',
  'dehaze',
  'vibrance',
  'saturation',
  ...HSL_KEYS,
] as const

function emptyAdjustment(imageId: number): EditAdjustment {
  const base: Record<string, number> = {}
  for (const c of SLIDER_COLS) base[c] = 0
  base.temperature = NEUTRAL_TEMPERATURE
  return { image_id: imageId, profile_id: null, ...(base as object) } as EditAdjustment
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Full develop slider set from a preset recipe (non-recipe sliders default to 0).
function settingsFromRecipe(recipe: ReturnType<typeof recipeFor>): Record<string, number> {
  const settings: Record<string, number> = {}
  for (const c of SLIDER_COLS) settings[c] = 0
  Object.assign(settings, recipe)
  return settings
}

// Write the same develop settings to every image in a session.
function applySettingsToSession(
  db: ReturnType<typeof getDb>,
  sessionId: number,
  profileId: number | null,
  settings: Record<string, number>,
  source: 'recipe' | 'learned'
): number {
  const images = db
    .prepare('SELECT id FROM images WHERE session_id = ?')
    .all(sessionId) as { id: number }[]
  const cols = SLIDER_COLS.join(', ')
  const placeholders = SLIDER_COLS.map((c) => `@${c}`).join(', ')
  const updates = SLIDER_COLS.map((c) => `${c}=excluded.${c}`).join(', ')
  const upsert = db.prepare(
    `INSERT INTO edit_adjustments (image_id, profile_id, ${cols}, source, updated_at)
     VALUES (@image_id, @profile_id, ${placeholders}, @source, CURRENT_TIMESTAMP)
     ON CONFLICT(image_id) DO UPDATE SET
       profile_id=excluded.profile_id, ${updates}, source=excluded.source, updated_at=CURRENT_TIMESTAMP`
  )
  const tx = db.transaction(() => {
    for (const img of images) upsert.run({ image_id: img.id, profile_id: profileId, source, ...settings })
  })
  tx()
  return images.length
}

export function registerEditIpc() {
  ipcMain.handle('edit:get-adjustments', (_e, imageId: number) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM edit_adjustments WHERE image_id = ?').get(imageId) as
      | EditAdjustment
      | undefined
    return row ?? emptyAdjustment(imageId)
  })

  ipcMain.handle('edit:save-adjustments', (_e, adj: EditAdjustment) => {
    const db = getDb()
    const cols = SLIDER_COLS.join(', ')
    const placeholders = SLIDER_COLS.map((c) => `@${c}`).join(', ')
    const updates = SLIDER_COLS.map((c) => `${c}=excluded.${c}`).join(', ')
    db.prepare(
      `INSERT INTO edit_adjustments (image_id, profile_id, ${cols}, source, updated_at)
       VALUES (@image_id, @profile_id, ${placeholders}, 'user', CURRENT_TIMESTAMP)
       ON CONFLICT(image_id) DO UPDATE SET
         profile_id=excluded.profile_id, ${updates}, source='user', updated_at=CURRENT_TIMESTAMP`
    ).run(adj as unknown as Record<string, unknown>)
  })

  // Apply a profile across a session. If the profile has >= MIN_EXAMPLES
  // user-edited examples, train a ridge model on them and predict per-image
  // sliders (so each photo lands on the look despite a different base exposure).
  // Otherwise fall back to the base-recipe path.
  ipcMain.handle('edit:apply-profile', async (_e, sessionId: number, profileId: number) => {
    const db = getDb()
    const profile = db.prepare('SELECT * FROM ai_profiles WHERE id = ?').get(profileId) as
      | ProfileRecord
      | undefined
    if (!profile)
      return { applied: 0, mode: 'recipe' as const, trainedFrom: 0, needed: MIN_EXAMPLES }

    const avg = (a: number, b: number, c: number) => (a + b + c) / 3
    const tempOffset = avg(profile.temperature_1, profile.temperature_2, profile.temperature_3) * 20
    const tintOffset = avg(profile.tint_1, profile.tint_2, profile.tint_3) * 0.5
    const expOffset = (avg(profile.exposure_1, profile.exposure_2, profile.exposure_3) / 100) * 2
    const recipe = recipeFor(profile.base_preset)
    const recipeSettings = settingsFromRecipe(recipe)
    recipeSettings.temperature = clamp(recipe.temperature + tempOffset, 2000, 12000)
    recipeSettings.tint = clamp(recipe.tint + tintOffset, -100, 100)
    recipeSettings.exposure = clamp(recipe.exposure + expOffset, -5, 5)

    // Gather the profile's hand-edited examples (must have a thumbnail to read).
    const exampleRows = db
      .prepare(
        `SELECT a.*, i.thumbnail_path AS thumbnail_path
         FROM edit_adjustments a JOIN images i ON i.id = a.image_id
         WHERE a.profile_id = ? AND a.source = 'user' AND i.thumbnail_path IS NOT NULL`
      )
      .all(profileId) as (EditAdjustment & { thumbnail_path: string })[]

    if (exampleRows.length < MIN_EXAMPLES) {
      return {
        applied: applySettingsToSession(db, sessionId, profileId, recipeSettings, 'recipe'),
        mode: 'recipe' as const,
        trainedFrom: exampleRows.length,
        needed: Math.max(0, MIN_EXAMPLES - exampleRows.length),
      }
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
    const exampleFeatures = await mapWithConcurrency(
      exampleRows,
      EXTRACT_CONCURRENCY,
      (row) => extract(row.thumbnail_path)
    )
    const examples: TrainingExample[] = []
    const hslExamples: { hsl: Record<string, number> }[] = []
    for (let i = 0; i < exampleRows.length; i++) {
      const row = exampleRows[i]
      const sliders: Record<string, number> = {}
      for (const k of DEVELOP_SLIDERS) sliders[k] = (row as Record<string, number>)[k] ?? 0
      examples.push({ features: exampleFeatures[i], sliders })
      const hsl: Record<string, number> = {}
      for (const k of HSL_KEYS) hsl[k] = (row as Record<string, number>)[k] ?? 0
      hslExamples.push({ hsl })
    }

    let model
    try {
      model = trainSliderModel(examples)
    } catch {
      // Degenerate training data — fall back to the recipe for the whole batch.
      return {
        applied: applySettingsToSession(db, sessionId, profileId, recipeSettings, 'recipe'),
        mode: 'recipe' as const,
        trainedFrom: exampleRows.length,
        needed: Math.max(0, MIN_EXAMPLES - exampleRows.length),
      }
    }
    const hslMean = meanHsl(hslExamples)

    // Predict per image across the session.
    const images = db
      .prepare('SELECT id, file_path, thumbnail_path FROM images WHERE session_id = ?')
      .all(sessionId) as { id: number; file_path: string; thumbnail_path: string | null }[]

    // Empty session: never claim success on 0 photos.
    if (images.length === 0) {
      return { applied: 0, mode: 'recipe' as const, trainedFrom: exampleRows.length, needed: 0 }
    }

    const total = images.length
    // Throttle progress: at most ~100 events over the run, plus a final exact one.
    const step = Math.max(1, Math.floor(total / 100))
    let done = 0
    const emit = (n: number) => {
      for (const w of BrowserWindow.getAllWindows())
        w.webContents.send('images:apply-progress', { done: n, total })
    }

    // Extract features for every session image in parallel, then collect the
    // predicted settings. DB writes stay serialized below.
    const predictions = await mapWithConcurrency(images, EXTRACT_CONCURRENCY, async (img) => {
      let predicted: Record<string, number>
      // Never feed raw originals to sharp: only extract when a thumbnail exists.
      // Images without a thumbnail get the recipe fallback directly (a 45MP RAW
      // decode is huge and sharp can't decode most RAW anyway). When an image
      // falls back to recipe values we still merge in the learned hslMean — the
      // color "look" is a constant, so a single bad frame must not drop it.
      if (img.thumbnail_path == null) {
        predicted = { ...recipeSettings, ...hslMean }
      } else {
        const features = await extract(img.thumbnail_path)
        // NaN/Infinity guard + undecodable guard → recipe fallback (with look).
        if (features.some((n) => !Number.isFinite(n)) || features.every((n) => n === 0)) {
          predicted = { ...recipeSettings, ...hslMean }
        } else {
          predicted = { ...predictSliders(model, features), ...hslMean }
        }
      }
      const settings: Record<string, number> = {}
      for (const c of SLIDER_COLS) settings[c] = predicted[c] ?? recipeSettings[c] ?? 0
      done++
      if (done % step === 0) emit(done)
      return { imageId: img.id, settings }
    })

    // Serialize the writes in a single transaction (mirror applySettingsToSession).
    const cols = SLIDER_COLS.join(', ')
    const placeholders = SLIDER_COLS.map((c) => `@${c}`).join(', ')
    const updates = SLIDER_COLS.map((c) => `${c}=excluded.${c}`).join(', ')
    const upsert = db.prepare(
      `INSERT INTO edit_adjustments (image_id, profile_id, ${cols}, source, updated_at)
       VALUES (@image_id, @profile_id, ${placeholders}, 'learned', CURRENT_TIMESTAMP)
       ON CONFLICT(image_id) DO UPDATE SET
         profile_id=excluded.profile_id, ${updates}, source='learned', updated_at=CURRENT_TIMESTAMP`
    )
    const tx = db.transaction(() => {
      for (const p of predictions)
        upsert.run({ image_id: p.imageId, profile_id: profileId, ...p.settings })
    })
    tx()

    // Always emit a final exact progress event.
    emit(total)

    return { applied: total, mode: 'learned' as const, trainedFrom: exampleRows.length, needed: 0 }
  })

  // Apply a built-in Aftershoot base preset directly to every image in a
  // session — no profile/wizard required. The fast path for "preset → all".
  ipcMain.handle('edit:apply-preset', (_e, sessionId: number, presetKey: string) => {
    const db = getDb()
    const settings = settingsFromRecipe(recipeFor(presetKey))
    return { applied: applySettingsToSession(db, sessionId, null, settings, 'recipe') }
  })
}
