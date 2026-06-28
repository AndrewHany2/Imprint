import { ipcMain } from 'electron'
import { getDb } from '../db'
import { HSL_KEYS, type EditAdjustment, type ProfileRecord } from '../types'
import { recipeFor } from '../presets'

const NEUTRAL_TEMPERATURE = 5500

const SLIDER_COLS = [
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
  ...HSL_KEYS,
] as const

function emptyAdjustment(imageId: number): EditAdjustment {
  const base: Record<string, number> = {}
  for (const c of SLIDER_COLS) base[c] = 0
  base.temperature = NEUTRAL_TEMPERATURE
  return { image_id: imageId, profile_id: null, ...(base as object) } as EditAdjustment
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Full develop slider set from a preset recipe (non-recipe sliders default to 0).
function settingsFromRecipe(recipe: ReturnType<typeof recipeFor>): Record<string, number> {
  const settings: Record<string, number> = {}
  for (const c of SLIDER_COLS) settings[c] = 0
  Object.assign(settings, recipe)
  return settings
}

// Write the same develop settings to every image in a session.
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

export function registerEditIpc() {
  ipcMain.handle('edit:get-adjustments', (_e, imageId: number) => {
    const db = getDb()
    const row = db.prepare('SELECT * FROM edit_adjustments WHERE image_id = ?').get(imageId) as
      | EditAdjustment
      | undefined
    return row ?? emptyAdjustment(imageId)
  })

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

  // Apply a profile across every image in a session: bake the chosen base
  // preset's full develop recipe, then layer the wizard's exposure/temp/tint
  // samples on top as refinements. Writes the complete slider set per image.
  ipcMain.handle('edit:apply-profile', (_e, sessionId: number, profileId: number) => {
    const db = getDb()
    const profile = db.prepare('SELECT * FROM ai_profiles WHERE id = ?').get(profileId) as
      | ProfileRecord
      | undefined
    if (!profile) return { applied: 0 }

    const avg = (a: number, b: number, c: number) => (a + b + c) / 3

    // Map the wizard sample sliders (-100..100) onto real refinement deltas.
    const tempOffset = avg(profile.temperature_1, profile.temperature_2, profile.temperature_3) * 20
    const tintOffset = avg(profile.tint_1, profile.tint_2, profile.tint_3) * 0.5
    const expOffset = (avg(profile.exposure_1, profile.exposure_2, profile.exposure_3) / 100) * 2

    const recipe = recipeFor(profile.base_preset)
    const settings = settingsFromRecipe(recipe)
    settings.temperature = clamp(recipe.temperature + tempOffset, 2000, 12000)
    settings.tint = clamp(recipe.tint + tintOffset, -100, 100)
    settings.exposure = clamp(recipe.exposure + expOffset, -5, 5)

    return { applied: applySettingsToSession(db, sessionId, profileId, settings, 'recipe') }
  })

  // Apply a built-in Aftershoot base preset directly to every image in a
  // session — no profile/wizard required. The fast path for "preset → all".
  ipcMain.handle('edit:apply-preset', (_e, sessionId: number, presetKey: string) => {
    const db = getDb()
    const settings = settingsFromRecipe(recipeFor(presetKey))
    return { applied: applySettingsToSession(db, sessionId, null, settings, 'recipe') }
  })
}
