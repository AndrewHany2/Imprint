import { describe, it, expect } from 'vitest'
import { planProfileApply, recipeSettingsFor, SLIDER_COLS } from './applyProfile'
import { MIN_EXAMPLES, DEVELOP_SLIDERS } from './profileModel'
import { HSL_KEYS, type ProfileRecord } from '../types'
import type { ExampleRow, SessionImage } from './applyProfile'

// A profile with neutral wizard samples and no base preset (NEUTRAL_RECIPE).
function makeProfile(over: Partial<ProfileRecord> = {}): ProfileRecord {
  return {
    id: 1,
    name: 'P',
    type: 'instant',
    preset_name: null,
    base_preset: null,
    profile_type: 'WB',
    exposure_1: 0,
    exposure_2: 0,
    exposure_3: 0,
    temperature_1: 0,
    temperature_2: 0,
    temperature_3: 0,
    tint_1: 0,
    tint_2: 0,
    tint_3: 0,
    created_at: '',
    ...over,
  }
}

// Build an example training row at a given brightness with a target edit.
function exampleRow(id: number, sliders: Record<string, number>): ExampleRow {
  const base: Record<string, number> = {}
  for (const k of DEVELOP_SLIDERS) base[k] = 0
  for (const k of HSL_KEYS) base[k] = 0
  Object.assign(base, sliders)
  return { image_id: id, profile_id: 1, thumbnail_path: `thumb-${id}.jpg`, ...(base as object) } as ExampleRow
}

function sessionImage(id: number, thumb: string | null): SessionImage {
  return { id, file_path: `raw-${id}.cr2`, thumbnail_path: thumb }
}

// Deterministic feature extractor keyed by the thumbnail filename: the trailing
// number is the "brightness", placed in feature[0]. Lets tests drive the model.
const featureFor = (brightness: number) => [brightness, 0.5, 0.5]
function fakeExtract(level: Record<string, number>) {
  return async (path: string) => {
    const m = /thumb-(\d+)/.exec(path) ?? /sess-(\d+)/.exec(path)
    const id = m ? Number(m[1]) : 0
    return featureFor(level[id] ?? 0.5)
  }
}

describe('planProfileApply', () => {
  it('returns an empty recipe plan when the profile is missing', async () => {
    const plan = await planProfileApply({
      profile: undefined,
      exampleRows: [],
      sessionImages: [sessionImage(1, 'sess-1.jpg')],
      extractFeatures: async () => [0, 0, 0],
    })
    expect(plan).toEqual({ mode: 'recipe', trainedFrom: 0, needed: MIN_EXAMPLES, applied: 0, writes: [] })
  })

  it('below threshold → recipe writes for every session image, with needed countdown', async () => {
    const examples = [exampleRow(1, {}), exampleRow(2, {}), exampleRow(3, {})] // 3 < 5
    const session = [sessionImage(10, 'a.jpg'), sessionImage(11, 'b.jpg')]
    const plan = await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: async () => [0.5, 0.5, 0.5],
    })
    expect(plan.mode).toBe('recipe')
    expect(plan.trainedFrom).toBe(3)
    expect(plan.needed).toBe(MIN_EXAMPLES - 3)
    expect(plan.applied).toBe(2)
    expect(plan.writes).toHaveLength(2)
    expect(plan.writes.every((w) => w.source === 'recipe')).toBe(true)
    // Every write carries a complete SLIDER_COLS row.
    for (const w of plan.writes)
      for (const c of SLIDER_COLS) expect(typeof w.settings[c]).toBe('number')
  })

  it('at threshold → learned writes stamped source=learned, one per session image', async () => {
    // 5 examples: darker frames pushed up in exposure, brighter pulled down.
    const levels: Record<number, number> = { 1: 0.1, 2: 0.3, 3: 0.5, 4: 0.7, 5: 0.9 }
    const examples = [
      exampleRow(1, { exposure: 2 }),
      exampleRow(2, { exposure: 1 }),
      exampleRow(3, { exposure: 0 }),
      exampleRow(4, { exposure: -1 }),
      exampleRow(5, { exposure: -2 }),
    ]
    const session = [sessionImage(20, 'thumb-1.jpg'), sessionImage(21, 'thumb-5.jpg')]
    const plan = await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: fakeExtract(levels),
    })
    expect(plan.mode).toBe('learned')
    expect(plan.trainedFrom).toBe(5)
    expect(plan.needed).toBe(0)
    expect(plan.applied).toBe(2)
    expect(plan.writes.every((w) => w.source === 'learned')).toBe(true)
    // The darker session frame (thumb-1) gets more exposure than the bright one.
    const dark = plan.writes.find((w) => w.imageId === 20)!
    const bright = plan.writes.find((w) => w.imageId === 21)!
    expect(dark.settings.exposure).toBeGreaterThan(bright.settings.exposure)
  })

  it('empty session after a successful train → recipe plan, applied 0 (no false success)', async () => {
    const examples = [1, 2, 3, 4, 5].map((i) => exampleRow(i, { exposure: 1 }))
    const plan = await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: [],
      extractFeatures: fakeExtract({}),
    })
    expect(plan.mode).toBe('recipe')
    expect(plan.applied).toBe(0)
    expect(plan.trainedFrom).toBe(5)
    expect(plan.writes).toHaveLength(0)
  })

  it('thumbnail-less image is never extracted and takes the recipe fallback', async () => {
    const examples = [1, 2, 3, 4, 5].map((i) => exampleRow(i, { exposure: 1 }))
    const extracted: string[] = []
    const session = [sessionImage(30, null), sessionImage(31, 'thumb-3.jpg')]
    const plan = await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: async (p) => {
        extracted.push(p)
        return featureFor(0.5)
      },
    })
    // The raw original (id 30) path is never passed to extractFeatures.
    expect(extracted.some((p) => p.includes('raw-30'))).toBe(false)
    expect(plan.applied).toBe(2)
    expect(plan.mode).toBe('learned')
  })

  it('a non-finite feature vector routes that image to the recipe fallback (no NaN written)', async () => {
    const examples = [1, 2, 3, 4, 5].map((i) => exampleRow(i, { exposure: 1 }))
    const session = [sessionImage(40, 'thumb-1.jpg')]
    const plan = await planProfileApply({
      profile: makeProfile({ base_preset: 'True to Color' }),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: async () => [NaN, 0.5, 0.5],
      concurrency: 1,
    })
    const w = plan.writes[0]
    for (const c of SLIDER_COLS) expect(Number.isFinite(w.settings[c])).toBe(true)
  })

  it('reports running progress and a final exact tick', async () => {
    const examples = [1, 2, 3, 4, 5].map((i) => exampleRow(i, { exposure: 1 }))
    const session = Array.from({ length: 7 }, (_, i) => sessionImage(100 + i, `thumb-3.jpg`))
    const seen: Array<[number, number]> = []
    const plan = await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: fakeExtract({}),
      concurrency: 2,
      onProgress: (done, total) => seen.push([done, total]),
    })
    expect(plan.applied).toBe(7)
    // Progress is monotonic and ends exactly at total.
    expect(seen.length).toBeGreaterThan(0)
    expect(seen[seen.length - 1]).toEqual([7, 7])
    expect(seen.every(([, t]) => t === 7)).toBe(true)
  })

  it('decodes a shared training/session thumbnail only once (in-run cache)', async () => {
    const examples = [1, 2, 3, 4, 5].map((i) => exampleRow(i, { exposure: 1 }))
    // Session reuses thumb-1.jpg, which is also a training thumbnail.
    const session = [sessionImage(50, 'thumb-1.jpg')]
    const counts: Record<string, number> = {}
    await planProfileApply({
      profile: makeProfile(),
      exampleRows: examples,
      sessionImages: session,
      extractFeatures: async (p) => {
        counts[p] = (counts[p] ?? 0) + 1
        return featureFor(0.5)
      },
    })
    expect(counts['thumb-1.jpg']).toBe(1)
  })
})

describe('recipeSettingsFor', () => {
  it('applies wizard offsets on top of the base recipe, clamped to ranges', () => {
    // temperature_n averaged * 20 added to the recipe Kelvin; tint avg*0.5; exp avg/100*2.
    const profile = makeProfile({
      base_preset: 'True to Color', // temperature 5500, tint 0, exposure 0.1
      temperature_1: 100,
      temperature_2: 100,
      temperature_3: 100, // +2000K → 7500
      tint_1: 20,
      tint_2: 20,
      tint_3: 20, // +10
      exposure_1: 50,
      exposure_2: 50,
      exposure_3: 50, // +1.0 stop → 1.1
    })
    const s = recipeSettingsFor(profile)
    expect(s.temperature).toBeCloseTo(7500, 5)
    expect(s.tint).toBeCloseTo(10, 5)
    expect(s.exposure).toBeCloseTo(1.1, 5)
  })

  it('clamps extreme offsets to slider bounds', () => {
    const profile = makeProfile({
      temperature_1: 100000,
      temperature_2: 100000,
      temperature_3: 100000,
      exposure_1: 100000,
      exposure_2: 100000,
      exposure_3: 100000,
    })
    const s = recipeSettingsFor(profile)
    expect(s.temperature).toBe(12000)
    expect(s.exposure).toBe(5)
  })
})
