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
