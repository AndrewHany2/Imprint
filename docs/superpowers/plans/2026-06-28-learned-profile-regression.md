# Learned Profile (Ridge Regression) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make "Edit All Photos" learn the photographer's look from their own example edits and apply it per-photo, so each image lands on the intended look despite a different base exposure/white balance.

**Architecture:** A per-profile ridge (L2-regularized linear) regressor, trained on demand in the Electron main process from the user's hand-edited photos (`source='user'` rows). It maps a ~16-dim image-feature vector → the 13 develop sliders, predicting each photo's settings individually. Pure JS/TS — no ONNX, no Python, no model download. Below a small example threshold it falls back to today's recipe behavior. Output flows through the existing `edit_adjustments` → slider/preview/export pipeline unchanged.

**Tech Stack:** TypeScript, Electron main process, better-sqlite3, sharp (feature extraction from cached 480px thumbnails), exifr (EXIF), vitest (new — tests).

## Global Constraints

- Develop sliders predicted per-image (exact order): `temperature, tint, exposure, contrast, highlights, shadows, whites, blacks, texture, clarity, dehaze, vibrance, saturation` (13 total).
- Slider clamp ranges: `temperature` 2000–12000; `exposure` −5..5; every other develop slider and all HSL keys −100..100.
- HSL (24 keys from `HSL_KEYS`) are NOT predicted in this build — they are set to the per-profile mean of the training rows.
- Minimum example edits to use the learned model: `MIN_EXAMPLES = 5`. Below it → existing recipe path.
- Ridge regularization default: `lambda = 1.0`. The bias term is never regularized.
- Training rows for a profile = `edit_adjustments` where `profile_id = ?` AND `source = 'user'`.
- `source` values: `'user'` (manual edits), `'recipe'` (base-preset / wizard apply), `'learned'` (model predictions). Default `'user'`.
- Feature extraction reads the cached 480px thumbnail (`images.thumbnail_path`); never the full RAW.
- New tested modules (`ridge.ts`, `features.ts`, `profileModel.ts`) must NOT import `electron` — keep them runnable under vitest in plain Node.

---

### Task 1: Test infrastructure (vitest)

**Files:**
- Modify: `package.json` (devDependencies + scripts)
- Create: `vitest.config.ts`
- Create: `electron/ai/__tests__/smoke.test.ts` (temporary, deleted in this task's last step)

**Interfaces:**
- Produces: a working `npm test` / `npx vitest run` command for all later tasks.

- [ ] **Step 1: Install vitest**

Run:
```bash
npm install -D vitest@^2.1.0
```
Expected: vitest added under devDependencies; no peer-dep errors.

- [ ] **Step 2: Add the test script**

In `package.json`, add to the `"scripts"` block (after `"typecheck"`):
```json
    "typecheck": "tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json",
    "test": "vitest run",
    "test:watch": "vitest"
```

- [ ] **Step 3: Create the vitest config**

Create `vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['electron/**/*.test.ts', 'src/**/*.test.ts'],
  },
})
```

- [ ] **Step 4: Add a smoke test and run it**

Create `electron/ai/__tests__/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest'

describe('vitest', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
```

Run: `npx vitest run`
Expected: PASS — 1 test passed.

- [ ] **Step 5: Delete the smoke test and commit**

```bash
rm electron/ai/__tests__/smoke.test.ts
git add package.json package-lock.json vitest.config.ts
git commit -m "test: add vitest test runner"
```
(If the project is not a git repo, skip the commit steps throughout this plan.)

---

### Task 2: Ridge regression (`electron/ai/ridge.ts`)

Pure multi-output ridge regression. No domain knowledge, no I/O.

**Files:**
- Create: `electron/ai/ridge.ts`
- Test: `electron/ai/ridge.test.ts`

**Interfaces:**
- Produces:
  - `interface RidgeModel { weights: number[][]; featureMean: number[]; featureStd: number[] }`
    where `weights` has shape `[nFeatures + 1][nOutputs]` (last feature row is the bias).
  - `trainRidge(X: number[][], Y: number[][], lambda?: number): RidgeModel` — `X` is `[nSamples][nFeatures]`, `Y` is `[nSamples][nOutputs]`. Default `lambda = 1.0`.
  - `predict(model: RidgeModel, x: number[]): number[]` — returns `nOutputs` values.

- [ ] **Step 1: Write the failing test**

Create `electron/ai/ridge.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { trainRidge, predict } from './ridge'

describe('ridge regression', () => {
  it('recovers a known linear relationship (single output)', () => {
    // y = 2*f0 - 3*f1 + 5
    const X = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ]
    const Y = X.map(([a, b]) => [2 * a - 3 * b + 5])
    const model = trainRidge(X, Y, 0.0001)
    expect(predict(model, [3, 1])[0]).toBeCloseTo(2 * 3 - 3 * 1 + 5, 1)
    expect(predict(model, [-1, 4])[0]).toBeCloseTo(2 * -1 - 3 * 4 + 5, 1)
  })

  it('handles multiple outputs at once', () => {
    const X = [[0], [1], [2], [3]]
    const Y = X.map(([a]) => [a + 1, -2 * a]) // out0 = a+1, out1 = -2a
    const model = trainRidge(X, Y, 0.0001)
    const p = predict(model, [5])
    expect(p[0]).toBeCloseTo(6, 1)
    expect(p[1]).toBeCloseTo(-10, 1)
  })

  it('stays finite on a degenerate (constant) feature via regularization', () => {
    const X = [[1, 0.5], [1, 0.5], [1, 0.5], [1, 0.5]] // feature 0 is constant
    const Y = [[10], [10], [11], [9]]
    const model = trainRidge(X, Y, 1.0)
    const out = predict(model, [1, 0.5])[0]
    expect(Number.isFinite(out)).toBe(true)
    expect(out).toBeGreaterThan(5)
    expect(out).toBeLessThan(15)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run electron/ai/ridge.test.ts`
Expected: FAIL — cannot find module `./ridge`.

- [ ] **Step 3: Implement `electron/ai/ridge.ts`**

```ts
// Pure multi-output ridge regression. No I/O, no domain knowledge.
// Solves, per output column, W = (XsᵀXs + λI)⁻¹ XsᵀY on standardized,
// bias-augmented features. The bias term is never regularized.

export interface RidgeModel {
  // weights[feature][output]; the final row (index nFeatures) is the bias.
  weights: number[][]
  featureMean: number[]
  featureStd: number[]
}

function standardizeColumns(X: number[][]): { mean: number[]; std: number[] } {
  const n = X.length
  const d = X[0]?.length ?? 0
  const mean = new Array(d).fill(0)
  const std = new Array(d).fill(0)
  for (const row of X) for (let j = 0; j < d; j++) mean[j] += row[j]
  for (let j = 0; j < d; j++) mean[j] /= n
  for (const row of X) for (let j = 0; j < d; j++) std[j] += (row[j] - mean[j]) ** 2
  for (let j = 0; j < d; j++) {
    std[j] = Math.sqrt(std[j] / n)
    if (std[j] < 1e-8) std[j] = 1 // guard constant features
  }
  return { mean, std }
}

// Augment a standardized row with a trailing bias term of 1.
function augment(row: number[], mean: number[], std: number[]): number[] {
  const out = new Array(row.length + 1)
  for (let j = 0; j < row.length; j++) out[j] = (row[j] - mean[j]) / std[j]
  out[row.length] = 1
  return out
}

// Invert a square matrix via Gauss-Jordan elimination with partial pivoting.
function invert(A: number[][]): number[][] {
  const n = A.length
  const M = A.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-12) continue // singular column; leave as-is
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    const pv = M[col][col]
    for (let j = 0; j < 2 * n; j++) M[col][j] /= pv
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col]
      for (let j = 0; j < 2 * n; j++) M[r][j] -= factor * M[col][j]
    }
  }
  return M.map((row) => row.slice(n))
}

export function trainRidge(X: number[][], Y: number[][], lambda = 1.0): RidgeModel {
  const n = X.length
  const nFeat = X[0].length
  const nOut = Y[0].length
  const { mean, std } = standardizeColumns(X)
  const Xa = X.map((row) => augment(row, mean, std)) // n x (nFeat+1)
  const dim = nFeat + 1

  // A = XaᵀXa + λI (do not penalize the bias diagonal at index nFeat)
  const A: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0))
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j < dim; j++) {
      let s = 0
      for (let k = 0; k < n; k++) s += Xa[k][i] * Xa[k][j]
      A[i][j] = s
    }
    if (i < nFeat) A[i][i] += lambda
  }

  // B = XaᵀY  → dim x nOut
  const B: number[][] = Array.from({ length: dim }, () => new Array(nOut).fill(0))
  for (let i = 0; i < dim; i++)
    for (let o = 0; o < nOut; o++) {
      let s = 0
      for (let k = 0; k < n; k++) s += Xa[k][i] * Y[k][o]
      B[i][o] = s
    }

  const Ainv = invert(A)
  // weights = Ainv * B → dim x nOut
  const weights: number[][] = Array.from({ length: dim }, () => new Array(nOut).fill(0))
  for (let i = 0; i < dim; i++)
    for (let o = 0; o < nOut; o++) {
      let s = 0
      for (let k = 0; k < dim; k++) s += Ainv[i][k] * B[k][o]
      weights[i][o] = s
    }

  return { weights, featureMean: mean, featureStd: std }
}

export function predict(model: RidgeModel, x: number[]): number[] {
  const xa = augment(x, model.featureMean, model.featureStd)
  const nOut = model.weights[0].length
  const out = new Array(nOut).fill(0)
  for (let o = 0; o < nOut; o++) {
    let s = 0
    for (let i = 0; i < xa.length; i++) s += xa[i] * model.weights[i][o]
    out[o] = s
  }
  return out
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run electron/ai/ridge.test.ts`
Expected: PASS — 3 tests passed.

- [ ] **Step 5: Commit**

```bash
git add electron/ai/ridge.ts electron/ai/ridge.test.ts
git commit -m "feat: add pure ridge regression"
```

---

### Task 3: Image feature extraction (`electron/ai/features.ts`)

Extract a fixed-order numeric feature vector from a thumbnail. Uses sharp + exifr. No electron import.

**Files:**
- Create: `electron/ai/features.ts`
- Test: `electron/ai/features.test.ts`

**Interfaces:**
- Consumes: a readable image file path (the cached 480px JPEG thumbnail).
- Produces:
  - `const FEATURE_NAMES: string[]` — fixed order; `FEATURE_LENGTH = FEATURE_NAMES.length` (16).
  - `extractFeatures(imagePath: string): Promise<number[]>` — always returns a length-`FEATURE_LENGTH` vector.

- [ ] **Step 1: Write the failing test**

Create `electron/ai/features.test.ts`:
```ts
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
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run electron/ai/features.test.ts`
Expected: FAIL — cannot find module `./features`.

- [ ] **Step 3: Implement `electron/ai/features.ts`**

```ts
import sharp from 'sharp'
import exifr from 'exifr'

// Fixed feature order. Index positions are a contract: train and predict must
// produce identically-ordered vectors. Do not reorder — append only.
export const FEATURE_NAMES = [
  'mean_r',
  'mean_g',
  'mean_b',
  'std_r',
  'std_g',
  'std_b',
  'luma_mean',
  'luma_median',
  'shadow_clip',
  'highlight_clip',
  'rg_ratio',
  'bg_ratio',
  'colorfulness',
  'contrast',
  'iso',
  'exposure_comp',
] as const

export const FEATURE_LENGTH = FEATURE_NAMES.length

const SAMPLE = 128 // downscaled edge for the per-pixel pass
const LUMA = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))))
  return sorted[idx]
}

export async function extractFeatures(imagePath: string): Promise<number[]> {
  try {
    const stats = await sharp(imagePath).stats()
    const [cr, cg, cb] = stats.channels
    const { data, info } = await sharp(imagePath)
      .resize(SAMPLE, SAMPLE, { fit: 'inside' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })

    const px = info.width * info.height
    const lumas: number[] = new Array(px)
    let shadow = 0
    let highlight = 0
    // Hasler–Süsstrunk colorfulness accumulators.
    let sumRg = 0
    let sumYb = 0
    let sumRg2 = 0
    let sumYb2 = 0
    for (let i = 0, p = 0; i < data.length; i += 3, p++) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const l = LUMA(r, g, b)
      lumas[p] = l
      if (l < 16) shadow++
      if (l > 240) highlight++
      const rg = r - g
      const yb = 0.5 * (r + g) - b
      sumRg += rg
      sumYb += yb
      sumRg2 += rg * rg
      sumYb2 += yb * yb
    }
    const meanRg = sumRg / px
    const meanYb = sumYb / px
    const stdRg = Math.sqrt(Math.max(0, sumRg2 / px - meanRg * meanRg))
    const stdYb = Math.sqrt(Math.max(0, sumYb2 / px - meanYb * meanYb))
    const colorfulness = Math.sqrt(stdRg ** 2 + stdYb ** 2) + 0.3 * Math.sqrt(meanRg ** 2 + meanYb ** 2)

    const sorted = [...lumas].sort((a, b) => a - b)
    const lumaMean = sorted.reduce((s, v) => s + v, 0) / px
    const lumaMedian = percentile(sorted, 50)
    const contrast = percentile(sorted, 95) - percentile(sorted, 5)

    let iso = 0
    let expComp = 0
    try {
      const meta = await exifr.parse(imagePath, ['ISO', 'ExposureCompensation']).catch(() => null)
      if (meta?.ISO) iso = Math.log10(Math.max(1, Number(meta.ISO))) / 4 // ~0..1 for 1..10000
      if (typeof meta?.ExposureCompensation === 'number')
        expComp = Math.max(-5, Math.min(5, meta.ExposureCompensation)) / 5
    } catch {
      /* no EXIF — leave at 0 */
    }

    return [
      cr.mean / 255,
      cg.mean / 255,
      cb.mean / 255,
      cr.stdev / 255,
      cg.stdev / 255,
      cb.stdev / 255,
      lumaMean / 255,
      lumaMedian / 255,
      shadow / px,
      highlight / px,
      cr.mean / (cg.mean + 1),
      cb.mean / (cg.mean + 1),
      colorfulness / 255,
      contrast / 255,
      iso,
      expComp,
    ]
  } catch {
    // Undecodable / missing file → neutral zero vector so the batch never crashes.
    return new Array(FEATURE_LENGTH).fill(0)
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run electron/ai/features.test.ts`
Expected: PASS — 4 tests passed.

- [ ] **Step 5: Commit**

```bash
git add electron/ai/features.ts electron/ai/features.test.ts
git commit -m "feat: add image feature extraction"
```

---

### Task 4: Profile model orchestration (`electron/ai/profileModel.ts`)

Pure glue between features and ridge: build the training matrices, predict, clamp, and compute HSL means. No I/O — callers pass already-extracted features.

**Files:**
- Create: `electron/ai/profileModel.ts`
- Test: `electron/ai/profileModel.test.ts`

**Interfaces:**
- Consumes: `trainRidge`, `predict`, `RidgeModel` from `./ridge`.
- Produces:
  - `const DEVELOP_SLIDERS: readonly string[]` (the 13 sliders, in order).
  - `const SLIDER_RANGES: Record<string, [number, number]>`.
  - `const MIN_EXAMPLES = 5`.
  - `interface TrainingExample { features: number[]; sliders: Record<string, number> }`
  - `clampSlider(key: string, value: number): number`
  - `trainSliderModel(examples: TrainingExample[]): RidgeModel`
  - `predictSliders(model: RidgeModel, features: number[]): Record<string, number>` — clamped.
  - `meanHsl(examples: { hsl: Record<string, number> }[]): Record<string, number>`

- [ ] **Step 1: Write the failing test**

Create `electron/ai/profileModel.test.ts`:
```ts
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
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run electron/ai/profileModel.test.ts`
Expected: FAIL — cannot find module `./profileModel`.

- [ ] **Step 3: Implement `electron/ai/profileModel.ts`**

```ts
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

export function meanHsl(examples: { hsl: Record<string, number> }[]): Record<string, number> {
  const sums: Record<string, number> = {}
  for (const e of examples)
    for (const [k, v] of Object.entries(e.hsl)) sums[k] = (sums[k] ?? 0) + v
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(sums)) out[k] = v / examples.length
  return out
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run electron/ai/profileModel.test.ts`
Expected: PASS — 5 tests passed.

- [ ] **Step 5: Commit**

```bash
git add electron/ai/profileModel.ts electron/ai/profileModel.test.ts
git commit -m "feat: add profile model train/predict glue"
```

---

### Task 5: DB migration + `source` stamping

Add the `source` column and stamp it so only manual edits become training examples.

**Files:**
- Modify: `electron/db.ts` (SCHEMA + `migrate`)
- Modify: `electron/ipc/edit.ts` (`save-adjustments`, `apply-profile`, `apply-preset`)

**Interfaces:**
- Produces: `edit_adjustments.source` column with values `'user' | 'recipe' | 'learned'` (default `'user'`); manual saves → `'user'`, recipe/preset applies → `'recipe'`.

- [ ] **Step 1: Add the column to the schema**

In `electron/db.ts`, inside the `edit_adjustments` `CREATE TABLE`, add a `source` line right before `exported`:
```
  saturation REAL DEFAULT 0,
${HSL_COLUMNS},
  source TEXT DEFAULT 'user',
  exported INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(image_id)
```

- [ ] **Step 2: Add the idempotent migration**

In `electron/db.ts`, inside `migrate()`, after the HSL-key loop (before the `profileCols` block), add:
```ts
  if (!existing.has('source')) {
    database.exec(`ALTER TABLE edit_adjustments ADD COLUMN source TEXT DEFAULT 'user'`)
  }
```

- [ ] **Step 3: Stamp `source='user'` on manual saves**

In `electron/ipc/edit.ts`, the `edit:save-adjustments` handler currently builds columns from `SLIDER_COLS`. Replace its body so `source` is written explicitly:
```ts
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
```

- [ ] **Step 4: Stamp `source` on bulk applies**

In `electron/ipc/edit.ts`, change `applySettingsToSession` to accept a `source` and write it. Update the signature and the upsert SQL:
```ts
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
```
Then update its two existing call sites in the same file to pass `'recipe'`:
```ts
    return { applied: applySettingsToSession(db, sessionId, profileId, settings, 'recipe') }
```
```ts
    return { applied: applySettingsToSession(db, sessionId, null, settings, 'recipe') }
```

- [ ] **Step 5: Typecheck and commit**

Run: `npm run typecheck`
Expected: no errors.
```bash
git add electron/db.ts electron/ipc/edit.ts
git commit -m "feat: add edit_adjustments.source and stamp edit origin"
```

---

### Task 6: Wire the learned path into `edit:apply-profile`

Make the handler async; if the profile has ≥ MIN_EXAMPLES user edits, train + predict per image; else recipe fallback. Stream progress and report the mode.

**Files:**
- Modify: `electron/ipc/edit.ts` (`edit:apply-profile` handler + imports)
- Modify: `electron/preload.ts` (`applyProfile` return type + progress subscription)
- Modify: `src/types/global.d.ts` (`applyProfile` result + `onApplyProgress`)

**Interfaces:**
- Consumes: `extractFeatures` (Task 3); `MIN_EXAMPLES, DEVELOP_SLIDERS, trainSliderModel, predictSliders, meanHsl, type TrainingExample` (Task 4); `HSL_KEYS` (existing `../types`).
- Produces: `applyProfile(...) => Promise<{ applied: number; mode: 'learned' | 'recipe'; trainedFrom: number }>` and an `images:apply-progress` event `{ done: number; total: number }`.

- [ ] **Step 1: Add imports to `electron/ipc/edit.ts`**

At the top of `electron/ipc/edit.ts`, add (and switch the `ipcMain` import line to also import `BrowserWindow`):
```ts
import { ipcMain, BrowserWindow } from 'electron'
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
```

- [ ] **Step 2: Replace the `edit:apply-profile` handler**

Replace the entire existing `ipcMain.handle('edit:apply-profile', ...)` block with:
```ts
  // Apply a profile across a session. If the profile has >= MIN_EXAMPLES
  // user-edited examples, train a ridge model on them and predict per-image
  // sliders (so each photo lands on the look despite a different base exposure).
  // Otherwise fall back to the base-recipe path.
  ipcMain.handle('edit:apply-profile', async (_e, sessionId: number, profileId: number) => {
    const db = getDb()
    const profile = db.prepare('SELECT * FROM ai_profiles WHERE id = ?').get(profileId) as
      | ProfileRecord
      | undefined
    if (!profile) return { applied: 0, mode: 'recipe' as const, trainedFrom: 0 }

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
      }
    }

    // Build training data from the example thumbnails.
    const examples: TrainingExample[] = []
    const hslExamples: { hsl: Record<string, number> }[] = []
    for (const row of exampleRows) {
      const features = await extractFeatures(row.thumbnail_path)
      const sliders: Record<string, number> = {}
      for (const k of DEVELOP_SLIDERS) sliders[k] = (row as Record<string, number>)[k] ?? 0
      examples.push({ features, sliders })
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
      }
    }
    const hslMean = meanHsl(hslExamples)

    // Predict per image across the session, streaming progress.
    const images = db
      .prepare('SELECT id, file_path, thumbnail_path FROM images WHERE session_id = ?')
      .all(sessionId) as { id: number; file_path: string; thumbnail_path: string | null }[]

    const cols = SLIDER_COLS.join(', ')
    const placeholders = SLIDER_COLS.map((c) => `@${c}`).join(', ')
    const updates = SLIDER_COLS.map((c) => `${c}=excluded.${c}`).join(', ')
    const upsert = db.prepare(
      `INSERT INTO edit_adjustments (image_id, profile_id, ${cols}, source, updated_at)
       VALUES (@image_id, @profile_id, ${placeholders}, 'learned', CURRENT_TIMESTAMP)
       ON CONFLICT(image_id) DO UPDATE SET
         profile_id=excluded.profile_id, ${updates}, source='learned', updated_at=CURRENT_TIMESTAMP`
    )

    let done = 0
    for (const img of images) {
      const src = img.thumbnail_path ?? img.file_path
      const features = await extractFeatures(src)
      const predicted = features.every((n) => n === 0)
        ? recipeSettings // undecodable image → recipe values for this one
        : { ...predictSliders(model, features), ...hslMean }
      const settings: Record<string, number> = {}
      for (const c of SLIDER_COLS) settings[c] = predicted[c] ?? recipeSettings[c] ?? 0
      upsert.run({ image_id: img.id, profile_id: profileId, ...settings })
      done++
      for (const w of BrowserWindow.getAllWindows())
        w.webContents.send('images:apply-progress', { done, total: images.length })
    }

    return { applied: images.length, mode: 'learned' as const, trainedFrom: exampleRows.length }
  })
```

- [ ] **Step 3: Expose the progress subscription + result type in preload**

In `electron/preload.ts`, replace the `applyProfile` line in the `// edit` section and add a progress subscriber:
```ts
  applyProfile: (sessionId: number, profileId: number) =>
    ipcRenderer.invoke('edit:apply-profile', sessionId, profileId),
  onApplyProgress: (cb: (p: { done: number; total: number }) => void) => {
    const listener = (_e: unknown, payload: { done: number; total: number }) => cb(payload)
    ipcRenderer.on('images:apply-progress', listener)
    return () => ipcRenderer.removeListener('images:apply-progress', listener)
  },
```

- [ ] **Step 4: Update the renderer API types**

In `src/types/global.d.ts`, change the `applyProfile` signature and add `onApplyProgress`:
```ts
  applyProfile: (
    sessionId: number,
    profileId: number
  ) => Promise<{ applied: number; mode: 'learned' | 'recipe'; trainedFrom: number }>
  onApplyProgress: (cb: (p: { done: number; total: number }) => void) => () => void
```

- [ ] **Step 5: Typecheck and commit**

Run: `npm run typecheck`
Expected: no errors.
```bash
git add electron/ipc/edit.ts electron/preload.ts src/types/global.d.ts
git commit -m "feat: train and apply learned profile per-image"
```

---

### Task 7: Surface mode + progress in the UI

Show whether the learned model or the recipe ran, and a live count while applying.

**Files:**
- Modify: `src/components/edit/EditPreferences.tsx`

**Interfaces:**
- Consumes: `applyProfile` result `{ mode, trainedFrom }` and `onApplyProgress` (Task 6).

- [ ] **Step 1: Add progress + status state and wire the result**

In `src/components/edit/EditPreferences.tsx`, add state near the other `useState` hooks:
```tsx
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [status, setStatus] = useState<string | null>(null)
```
Replace the `editAll` function body's profile branch and surrounding logic so it consumes the result and subscribes to progress:
```tsx
  const editAll = async () => {
    if (sessionId == null || applying) return
    setApplying(true)
    setStatus(null)
    setProgress(null)
    const unsub = window.api.onApplyProgress((p) => setProgress(p))
    try {
      if (activeProfileId != null) {
        const res = await window.api.applyProfile(sessionId, activeProfileId)
        setStatus(
          res.mode === 'learned'
            ? `Applied learned profile from ${res.trainedFrom} edits`
            : `Applied base recipe — edit ${5 - res.trainedFrom} more photo(s) to train`
        )
      } else if (selectedPreset != null) {
        await window.api.applyPreset(sessionId, selectedPreset)
        setStatus('Applied preset to all photos')
      } else {
        return
      }
      await refreshImages()
      bumpVersion()
    } finally {
      unsub()
      setProgress(null)
      setApplying(false)
    }
  }
```

- [ ] **Step 2: Render progress + status near the button**

In `src/components/edit/EditPreferences.tsx`, replace the final `<Button ...>` block with:
```tsx
      <div className="space-y-1.5">
        <Button onClick={editAll} disabled={applying || !canEditAll} className="w-full">
          {applying
            ? progress
              ? `Applying… ${progress.done}/${progress.total}`
              : 'Applying…'
            : 'Edit All Photos'}
        </Button>
        {status && <div className="text-[10px] text-faint">{status}</div>}
      </div>
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: no errors.

- [ ] **Step 4: Run the full test suite**

Run: `npm test`
Expected: all tests pass (ridge, features, profileModel).

- [ ] **Step 5: Commit**

```bash
git add src/components/edit/EditPreferences.tsx
git commit -m "feat: show learned-vs-recipe mode and apply progress"
```

---

## Manual verification (after Task 7)

1. `npm run dev`, import a folder of photos, create an Instant Profile, activate it.
2. Open the editor; hand-edit fewer than 5 photos under that profile; "Edit All Photos" → status reads "Applied base recipe — edit N more photo(s) to train".
3. Hand-edit ≥5 photos with deliberately different exposures; "Edit All Photos" → status reads "Applied learned profile from N edits", progress counts up, and darker/brighter photos receive different exposure values (inspect a few in the editor).

## Self-review notes

- Spec §3 modules → Tasks 2/3/4. §4 data flow + `source` → Tasks 5/6. §5 features/targets → Task 3 + Task 6 (HSL mean). §6 error handling → zero-vector fallback (Task 3), degenerate-train fallback + below-threshold (Task 6). §7 testing → Tasks 2/3/4. UI surfacing → Task 7.
- Type consistency: `RidgeModel`, `trainRidge`/`predict`, `trainSliderModel`/`predictSliders`/`meanHsl`/`clampSlider`, `DEVELOP_SLIDERS`, `MIN_EXAMPLES`, and the `applyProfile` result shape are used identically across tasks.
- No placeholders: every code step is complete and runnable.
