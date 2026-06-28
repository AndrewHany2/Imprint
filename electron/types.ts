// Shared data shapes used across IPC. Mirrored on the renderer in src/types.

export interface ImageRecord {
  id: number
  session_id: number
  file_path: string
  filename: string
  file_type: string
  orientation: string | null
  width: number | null
  height: number | null
  captured_at: string | null
  thumbnail_path: string | null
  culled: number
  star_rating: number
}

export interface ProfileRecord {
  id: number
  name: string
  type: string
  preset_name: string | null
  base_preset: string | null
  profile_type: string
  exposure_1: number
  exposure_2: number
  exposure_3: number
  temperature_1: number
  temperature_2: number
  temperature_3: number
  tint_1: number
  tint_2: number
  tint_3: number
  created_at: string
}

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

// Map an HSL field key to its Adobe Camera Raw XMP attribute name.
export function hslCrsName(key: HslKey): string {
  const [, color, channel] = key.split('_') as [string, HslColor, HslChannel]
  const Color = color.charAt(0).toUpperCase() + color.slice(1)
  const prefix =
    channel === 'hue' ? 'HueAdjustment' : channel === 'sat' ? 'SaturationAdjustment' : 'LuminanceAdjustment'
  return `${prefix}${Color}`
}

export interface CreateProfileInput {
  name: string
  preset_name: string | null
  base_preset: string | null
  profile_type: string
  exposure: [number, number, number]
  temperature: [number, number, number]
  tint: [number, number, number]
}
