import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'
import { extractFeatures, FEATURE_NAMES, FEATURE_LENGTH } from './features'

let dir: string
let midGray: string
let dark: string

beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'feat-'))
  midGray = path.join(dir, 'mid.jpg')
  dark = path.join(dir, 'dark.jpg')
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 128, g: 128, b: 128 } } })
    .jpeg()
    .toFile(midGray)
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 10, g: 10, b: 10 } } })
    .jpeg()
    .toFile(dark)
})

afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('extractFeatures', () => {
  it('returns a fixed-length vector', async () => {
    const v = await extractFeatures(midGray)
    expect(v).toHaveLength(FEATURE_LENGTH)
    expect(FEATURE_NAMES).toHaveLength(FEATURE_LENGTH)
    expect(v.every((n) => Number.isFinite(n))).toBe(true)
  })

  it('encodes brightness: a dark image has a lower luma-mean feature', async () => {
    const lumaIdx = FEATURE_NAMES.indexOf('luma_mean')
    const midV = await extractFeatures(midGray)
    const darkV = await extractFeatures(dark)
    expect(darkV[lumaIdx]).toBeLessThan(midV[lumaIdx])
  })

  it('reports high shadow-clipping for a near-black image', async () => {
    const idx = FEATURE_NAMES.indexOf('shadow_clip')
    const darkV = await extractFeatures(dark)
    expect(darkV[idx]).toBeGreaterThan(0.9)
  })

  it('falls back to a zero vector for an unreadable file', async () => {
    const v = await extractFeatures(path.join(dir, 'does-not-exist.jpg'))
    expect(v).toHaveLength(FEATURE_LENGTH)
    expect(v.every((n) => n === 0)).toBe(true)
  })

  it('reports exif_present=0 for a generated image with no camera EXIF', async () => {
    const idx = FEATURE_NAMES.indexOf('exif_present')
    expect(idx).toBeGreaterThanOrEqual(0)
    const v = await extractFeatures(midGray)
    expect(v[idx]).toBe(0)
  })
})
