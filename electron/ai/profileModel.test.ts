import { describe, it, expect } from 'vitest'
import {
  DEVELOP_SLIDERS,
  MIN_EXAMPLES,
  clampSlider,
  trainSliderModel,
  predictSliders,
  meanHsl,
  type TrainingExample,
} from './profileModel'

const zeroSliders = (): Record<string, number> =>
  Object.fromEntries(DEVELOP_SLIDERS.map((k) => [k, 0]))

describe('profileModel', () => {
  it('clamps each slider to its range', () => {
    expect(clampSlider('exposure', 99)).toBe(5)
    expect(clampSlider('exposure', -99)).toBe(-5)
    expect(clampSlider('temperature', 99999)).toBe(12000)
    expect(clampSlider('temperature', 0)).toBe(2000)
    expect(clampSlider('contrast', 250)).toBe(100)
    expect(clampSlider('contrast', -250)).toBe(-100)
  })

  it('treats non-finite slider values as the low bound', () => {
    expect(clampSlider('exposure', Number.NaN)).toBe(-5)
    expect(clampSlider('exposure', Number.POSITIVE_INFINITY)).toBe(5)
    expect(clampSlider('exposure', Number.NEGATIVE_INFINITY)).toBe(-5)
  })

  it('exposes the threshold and 13 develop sliders', () => {
    expect(MIN_EXAMPLES).toBe(5)
    expect(DEVELOP_SLIDERS).toHaveLength(13)
  })

  it('learns "darker photo → more positive exposure" from examples', () => {
    // feature[0] = brightness. The user pushed dark frames up, bright frames down.
    const examples: TrainingExample[] = [
      { features: [0.1], sliders: { ...zeroSliders(), exposure: 1.5 } },
      { features: [0.2], sliders: { ...zeroSliders(), exposure: 1.0 } },
      { features: [0.5], sliders: { ...zeroSliders(), exposure: 0.0 } },
      { features: [0.8], sliders: { ...zeroSliders(), exposure: -1.0 } },
      { features: [0.9], sliders: { ...zeroSliders(), exposure: -1.5 } },
    ]
    const model = trainSliderModel(examples)
    const darkPred = predictSliders(model, [0.05])
    const brightPred = predictSliders(model, [0.95])
    expect(darkPred.exposure).toBeGreaterThan(brightPred.exposure)
    expect(darkPred.exposure).toBeGreaterThan(0)
  })

  it('keeps every predicted slider inside its clamp range', () => {
    const examples: TrainingExample[] = [
      { features: [0.1], sliders: { ...zeroSliders(), exposure: 4 } },
      { features: [0.2], sliders: { ...zeroSliders(), exposure: 4 } },
      { features: [0.3], sliders: { ...zeroSliders(), exposure: 4 } },
      { features: [0.4], sliders: { ...zeroSliders(), exposure: 4 } },
      { features: [0.5], sliders: { ...zeroSliders(), exposure: 4 } },
    ]
    const model = trainSliderModel(examples)
    const pred = predictSliders(model, [10]) // far out of training range
    expect(pred.exposure).toBeLessThanOrEqual(5)
    expect(pred.exposure).toBeGreaterThanOrEqual(-5)
  })

  it('averages HSL across examples', () => {
    const out = meanHsl([
      { hsl: { hsl_red_hue: 10, hsl_red_sat: 0 } },
      { hsl: { hsl_red_hue: 30, hsl_red_sat: 4 } },
    ])
    expect(out.hsl_red_hue).toBe(20)
    expect(out.hsl_red_sat).toBe(2)
  })

  it('returns no keys for an empty example list', () => {
    expect(meanHsl([])).toEqual({})
  })

  it('divides by total example count, counting a missing key as 0', () => {
    const out = meanHsl([{ hsl: { a: 10 } }, { hsl: { b: 20 } }])
    expect(out).toEqual({ a: 5, b: 10 })
  })
})
