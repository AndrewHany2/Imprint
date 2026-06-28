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
  // 1 if the file carried ISO / exposure-comp EXIF, else 0. Lets the model tell
  // a genuine ISO-100 / 0-EV frame apart from one with no EXIF at all.
  'exif_present',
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
    // Decode the pixels exactly once: a single 128px raw pass feeds both the
    // per-channel stats (R/G/B mean & stdev) and every per-pixel feature below.
    const { data, info } = await sharp(imagePath)
      .resize(SAMPLE, SAMPLE, { fit: 'inside' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })

    const px = info.width * info.height
    const lumas: number[] = new Array(px)
    let shadow = 0
    let highlight = 0
    // Per-channel accumulators (sum and sum-of-squares) for R/G/B mean & stdev.
    let sumR = 0
    let sumG = 0
    let sumB = 0
    let sumR2 = 0
    let sumG2 = 0
    let sumB2 = 0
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
      sumR += r
      sumG += g
      sumB += b
      sumR2 += r * r
      sumG2 += g * g
      sumB2 += b * b
      const rg = r - g
      const yb = 0.5 * (r + g) - b
      sumRg += rg
      sumYb += yb
      sumRg2 += rg * rg
      sumYb2 += yb * yb
    }
    // Mirror sharp's stats: per-channel mean/stdev over the 0..255 buffer.
    const meanR = sumR / px
    const meanG = sumG / px
    const meanB = sumB / px
    const stdR = Math.sqrt(Math.max(0, sumR2 / px - meanR * meanR))
    const stdG = Math.sqrt(Math.max(0, sumG2 / px - meanG * meanG))
    const stdB = Math.sqrt(Math.max(0, sumB2 / px - meanB * meanB))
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
    let exifPresent = 0
    try {
      const meta = await exifr.parse(imagePath, ['ISO', 'ExposureCompensation']).catch(() => null)
      if (meta?.ISO) iso = Math.log10(Math.max(1, Number(meta.ISO))) / 4 // ~0..1 for 1..10000
      if (typeof meta?.ExposureCompensation === 'number')
        expComp = Math.max(-5, Math.min(5, meta.ExposureCompensation)) / 5
      if (meta?.ISO != null || typeof meta?.ExposureCompensation === 'number') exifPresent = 1
    } catch {
      /* no EXIF — leave at 0 */
    }

    return [
      meanR / 255,
      meanG / 255,
      meanB / 255,
      stdR / 255,
      stdG / 255,
      stdB / 255,
      lumaMean / 255,
      lumaMedian / 255,
      shadow / px,
      highlight / px,
      meanR / (meanG + 1),
      meanB / (meanG + 1),
      colorfulness / 255,
      contrast / 255,
      iso,
      expComp,
      exifPresent,
    ]
  } catch {
    // Undecodable / missing file → neutral zero vector so the batch never crashes.
    return new Array(FEATURE_LENGTH).fill(0)
  }
}
