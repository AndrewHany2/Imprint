// Lightroom-style HSL: 8 color bands × 3 channels (hue / saturation / luminance).
export const HSL_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'aqua',
  'blue',
  'purple',
  'magenta',
] as const
export const HSL_CHANNELS = ['hue', 'sat', 'lum'] as const

export type HslColor = (typeof HSL_COLORS)[number]
export type HslChannel = (typeof HSL_CHANNELS)[number]
export type HslKey = `hsl_${HslColor}_${HslChannel}`

export const HSL_KEYS: HslKey[] = HSL_COLORS.flatMap((c) =>
  HSL_CHANNELS.map((ch): HslKey => `hsl_${c}_${ch}`)
)

interface EditAdjustmentBase {
  id?: number
  image_id: number
  profile_id: number | null
  temperature: number
  tint: number
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  whites: number
  blacks: number
  texture: number
  clarity: number
  dehaze: number
  vibrance: number
  saturation: number
  crop_x: number
  crop_y: number
  crop_w: number
  crop_h: number
  straighten: number
  exported?: number
}

export type EditAdjustment = EditAdjustmentBase & Record<HslKey, number>

export type SliderKey =
  | 'temperature'
  | 'tint'
  | 'exposure'
  | 'contrast'
  | 'highlights'
  | 'shadows'
  | 'whites'
  | 'blacks'
  | 'texture'
  | 'clarity'
  | 'dehaze'
  | 'vibrance'
  | 'saturation'
  | HslKey

// Temperature is Kelvin (2000–12000); its neutral as-shot default is 5500, not 0.
export const NEUTRAL_TEMPERATURE = 5500

export function emptyAdjustment(imageId: number): EditAdjustment {
  const hsl = Object.fromEntries(HSL_KEYS.map((k) => [k, 0])) as Record<HslKey, number>
  return {
    image_id: imageId,
    profile_id: null,
    temperature: NEUTRAL_TEMPERATURE,
    tint: 0,
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    texture: 0,
    clarity: 0,
    dehaze: 0,
    vibrance: 0,
    saturation: 0,
    crop_x: 0,
    crop_y: 0,
    crop_w: 1,
    crop_h: 1,
    straighten: 0,
    ...hsl,
  }
}
