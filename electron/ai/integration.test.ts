import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'
import { extractFeatures } from './features'
import { DEVELOP_SLIDERS, trainSliderModel, predictSliders, type TrainingExample } from './profileModel'

// End-to-end exercise of the real AI pipeline on real image files:
// real feature extraction (sharp) -> ridge training -> per-image prediction.
// Simulates a photographer who consistently brightened dark frames, darkened
// bright frames, and applied a steady warm temperature. The learned model must
// reproduce that *adaptively*: a darker photo should receive more exposure.

let dir: string
const zeros = (): Record<string, number> => Object.fromEntries(DEVELOP_SLIDERS.map((k) => [k, 0]))

// Make a flat-gray JPEG at a given 0-255 brightness.
async function makeImage(file: string, level: number) {
  await sharp({
    create: { width: 96, height: 96, channels: 3, background: { r: level, g: level, b: level } },
  })
    .jpeg()
    .toFile(file)
}

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-int-'))
})
afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('learned profile pipeline (real images)', () => {
  it('adapts predicted exposure to each photo and holds the constant look', async () => {
    // The photographer's editing behavior, as (brightness, edit) example pairs.
    // exposure target is negatively correlated with brightness; temperature is
    // a steady 6500 regardless of the frame.
    const levels = [20, 60, 100, 150, 200, 240]
    const target = (level: number) => {
      const norm = level / 255 // 0..1
      return {
        ...zeros(),
        exposure: (0.5 - norm) * 6, // dark(+) -> bright(-), range ~ +2.9..-2.8
        temperature: 6500, // constant intended white balance
      }
    }

    const examples: TrainingExample[] = []
    for (let i = 0; i < levels.length; i++) {
      const file = path.join(dir, `train-${i}.jpg`)
      await makeImage(file, levels[i])
      const features = await extractFeatures(file)
      examples.push({ features, sliders: target(levels[i]) })
    }

    const model = trainSliderModel(examples)

    // Two fresh photos NOT in the training set: very dark and very bright.
    const darkFile = path.join(dir, 'new-dark.jpg')
    const brightFile = path.join(dir, 'new-bright.jpg')
    await makeImage(darkFile, 35)
    await makeImage(brightFile, 225)

    const darkPred = predictSliders(model, await extractFeatures(darkFile))
    const brightPred = predictSliders(model, await extractFeatures(brightFile))

    // 1) Per-image adaptation: the darker photo gets MORE exposure.
    expect(darkPred.exposure).toBeGreaterThan(brightPred.exposure)
    // 2) Direction is correct: dark pushed up, bright pulled down.
    expect(darkPred.exposure).toBeGreaterThan(0)
    expect(brightPred.exposure).toBeLessThan(0)
    // 3) The constant part of the look is reproduced (within clamp tolerance).
    expect(darkPred.temperature).toBeGreaterThan(6000)
    expect(brightPred.temperature).toBeGreaterThan(6000)
    // 4) Everything stays inside slider ranges.
    expect(darkPred.exposure).toBeLessThanOrEqual(5)
    expect(brightPred.exposure).toBeGreaterThanOrEqual(-5)
  })
})
