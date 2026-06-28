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

export interface CreateProfileInput {
  name: string
  preset_name: string | null
  base_preset: string | null
  profile_type: string
  exposure: [number, number, number]
  temperature: [number, number, number]
  tint: [number, number, number]
}
