// Built-in "Aftershoot" base presets. Each is a full develop recipe in real
// units (temperature in Kelvin; everything else on the -100..100 slider scale,
// exposure in stops). Keys match the base-style labels shown in the wizard.
// Applying a profile bakes the chosen recipe onto every image; the wizard's
// exposure/temperature/tint samples are layered on top as refinements.

export interface PresetRecipe {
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
}

export const BASE_PRESETS: Record<string, PresetRecipe> = {
  'True to Color': {
    temperature: 5500, tint: 0, exposure: 0.1, contrast: 5, highlights: -10, shadows: 10,
    whites: 5, blacks: -5, texture: 5, clarity: 5, dehaze: 0, vibrance: 10, saturation: 5,
  },
  'Light and Airy': {
    temperature: 5800, tint: 5, exposure: 0.5, contrast: -15, highlights: -25, shadows: 30,
    whites: 15, blacks: 15, texture: -10, clarity: -15, dehaze: -5, vibrance: 5, saturation: -10,
  },
  Editorial: {
    temperature: 5200, tint: -3, exposure: -0.2, contrast: 25, highlights: -15, shadows: -10,
    whites: -5, blacks: -25, texture: 15, clarity: 20, dehaze: 10, vibrance: -5, saturation: -8,
  },
  "Mastin's Fuji 400": {
    temperature: 6200, tint: 8, exposure: 0.2, contrast: 8, highlights: -20, shadows: 15,
    whites: 5, blacks: 10, texture: -5, clarity: -5, dehaze: -5, vibrance: 8, saturation: 3,
  },
  'Bold and Colorful': {
    temperature: 5400, tint: 0, exposure: 0.1, contrast: 30, highlights: -10, shadows: 5,
    whites: 10, blacks: -15, texture: 10, clarity: 15, dehaze: 15, vibrance: 30, saturation: 20,
  },
}

export const NEUTRAL_RECIPE: PresetRecipe = {
  temperature: 5500, tint: 0, exposure: 0, contrast: 0, highlights: 0, shadows: 0,
  whites: 0, blacks: 0, texture: 0, clarity: 0, dehaze: 0, vibrance: 0, saturation: 0,
}

export function recipeFor(key: string | null | undefined): PresetRecipe {
  return (key && BASE_PRESETS[key]) || NEUTRAL_RECIPE
}
