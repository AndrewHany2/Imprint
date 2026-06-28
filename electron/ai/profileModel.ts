import { trainRidge, predict, type RidgeModel } from './ridge'

// Predicted per-image, in this fixed order (matches edit_adjustments columns).
export const DEVELOP_SLIDERS = [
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
] as const

export const SLIDER_RANGES: Record<string, [number, number]> = {
  temperature: [2000, 12000],
  tint: [-100, 100],
  exposure: [-5, 5],
  contrast: [-100, 100],
  highlights: [-100, 100],
  shadows: [-100, 100],
  whites: [-100, 100],
  blacks: [-100, 100],
  texture: [-100, 100],
  clarity: [-100, 100],
  dehaze: [-100, 100],
  vibrance: [-100, 100],
  saturation: [-100, 100],
}

export const MIN_EXAMPLES = 5

export interface TrainingExample {
  features: number[]
  sliders: Record<string, number>
}

export function clampSlider(key: string, value: number): number {
  const [lo, hi] = SLIDER_RANGES[key] ?? [-100, 100]
  // A NaN prediction must never reach the DB; treat it as the low bound.
  // ±Infinity is left to the min/max below, which clamps it to hi/lo correctly.
  if (Number.isNaN(value)) return lo
  return Math.max(lo, Math.min(hi, value))
}

export function trainSliderModel(examples: TrainingExample[]): RidgeModel {
  const X = examples.map((e) => e.features)
  const Y = examples.map((e) => DEVELOP_SLIDERS.map((k) => e.sliders[k] ?? 0))
  return trainRidge(X, Y, 1.0)
}

export function predictSliders(model: RidgeModel, features: number[]): Record<string, number> {
  const raw = predict(model, features)
  const out: Record<string, number> = {}
  DEVELOP_SLIDERS.forEach((k, i) => {
    out[k] = clampSlider(k, raw[i])
  })
  return out
}

// Divides by total example count; a key absent from an example contributes 0.
export function meanHsl(examples: { hsl: Record<string, number> }[]): Record<string, number> {
  const sums: Record<string, number> = {}
  for (const e of examples)
    for (const [k, v] of Object.entries(e.hsl)) sums[k] = (sums[k] ?? 0) + v
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(sums)) out[k] = v / examples.length
  return out
}
