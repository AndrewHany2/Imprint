import { ipcMain, BrowserWindow } from 'electron'
import os from 'node:os'
import { getDb } from '../db'
import { type EditAdjustment, type ProfileRecord } from '../types'
import { recipeFor } from '../presets'
import { extractFeatures } from '../ai/features'
import {
  planProfileApply,
  SLIDER_COLS,
  type ExampleRow,
  type SessionImage,
} from '../ai/applyProfile'

const NEUTRAL_TEMPERATURE = 5500

const EXTRACT_CONCURRENCY = Math.max(4, Math.min(os.cpus().length, 8))

function emptyAdjustment(imageId: number): EditAdjustment {
  const base: Record<string, number> = {}
  for (const c of SLIDER_COLS) base[c] = 0
  base.temperature = NEUTRAL_TEMPERATURE
  base.crop_x = 0
  base.crop_y = 0
  base.crop_w = 1
  base.crop_h = 1
  base.straighten = 0
  return { image_id: imageId, profile_id: null, ...(base as object) } as EditAdjustment
}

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

  ipcMain.handle('edit:save-crop', (_e, imageId: number, crop: { crop_x: number; crop_y: number; crop_w: number; crop_h: number; straighten: number }) => {
    const db = getDb()
    const existing = db.prepare('SELECT image_id FROM edit_adjustments WHERE image_id = ?').get(imageId)
    if (existing) {
      db.prepare(
        `UPDATE edit_adjustments SET crop_x=@crop_x, crop_y=@crop_y, crop_w=@crop_w, crop_h=@crop_h, straighten=@straighten, updated_at=CURRENT_TIMESTAMP WHERE image_id=@image_id`
      ).run({ image_id: imageId, ...crop })
    } else {
      // First touch on an image with no adjustments row yet: insert crop only.
      db.prepare(
        `INSERT INTO edit_adjustments (image_id, crop_x, crop_y, crop_w, crop_h, straighten, source) VALUES (@image_id, @crop_x, @crop_y, @crop_w, @crop_h, @straighten, 'user')`
      ).run({ image_id: imageId, ...crop })
    }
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

  // Apply a profile across a session. If the profile has >= MIN_EXAMPLES
  // user-edited examples, train a ridge model on them and predict per-image
  // sliders (so each photo lands on the look despite a different base exposure).
  // Otherwise fall back to the base-recipe path. All branching/training/prediction
  // logic lives in the pure planProfileApply core (electron/ai/applyProfile.ts);
  // this wrapper only does the DB reads, the write transaction, and progress IPC.
  ipcMain.handle('edit:apply-profile', async (_e, sessionId: number, profileId: number) => {
    const db = getDb()
    const profile = db.prepare('SELECT * FROM ai_profiles WHERE id = ?').get(profileId) as
      | ProfileRecord
      | undefined

    // The profile's hand-edited examples (must have a thumbnail to read).
    const exampleRows = db
      .prepare(
        `SELECT a.*, i.thumbnail_path AS thumbnail_path
         FROM edit_adjustments a JOIN images i ON i.id = a.image_id
         WHERE a.profile_id = ? AND a.source = 'user' AND i.thumbnail_path IS NOT NULL`
      )
      .all(profileId) as ExampleRow[]

    const sessionImages = db
      .prepare('SELECT id, file_path, thumbnail_path FROM images WHERE session_id = ?')
      .all(sessionId) as SessionImage[]

    const total = sessionImages.length
    // Throttle progress: at most ~100 events over the run, plus a final exact one.
    const step = Math.max(1, Math.floor(total / 100))
    const emit = (n: number) => {
      for (const w of BrowserWindow.getAllWindows())
        w.webContents.send('images:apply-progress', { done: n, total })
    }

    const plan = await planProfileApply({
      profile,
      exampleRows,
      sessionImages,
      extractFeatures,
      concurrency: EXTRACT_CONCURRENCY,
      onProgress: (done) => {
        if (done % step === 0) emit(done)
      },
    })

    // Execute the write plan in a single transaction (writes stay serialized).
    if (plan.writes.length > 0) {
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
        for (const w of plan.writes)
          upsert.run({ image_id: w.imageId, profile_id: profileId, source: w.source, ...w.settings })
      })
      tx()
    }

    if (total > 0) emit(total) // final exact progress event

    return { applied: plan.applied, mode: plan.mode, trainedFrom: plan.trainedFrom, needed: plan.needed }
  })

  // Apply a built-in Aftershoot base preset directly to every image in a
  // session — no profile/wizard required. The fast path for "preset → all".
  ipcMain.handle('edit:apply-preset', (_e, sessionId: number, presetKey: string) => {
    const db = getDb()
    const settings = settingsFromRecipe(recipeFor(presetKey))
    return { applied: applySettingsToSession(db, sessionId, null, settings, 'recipe') }
  })
}
