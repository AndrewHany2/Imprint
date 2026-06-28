import { ipcMain, dialog, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { getDb } from '../db'
import type { CreateProfileInput, ProfileRecord } from '../types'

export function registerProfileIpc() {
  ipcMain.handle('profiles:create-instant', (_e, input: CreateProfileInput) => {
    const db = getDb()
    const info = db
      .prepare(
        `INSERT INTO ai_profiles
          (name, type, preset_name, base_preset, profile_type,
           exposure_1, exposure_2, exposure_3,
           temperature_1, temperature_2, temperature_3,
           tint_1, tint_2, tint_3)
         VALUES (?, 'instant', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.name,
        input.preset_name,
        input.base_preset,
        input.profile_type,
        input.exposure[0],
        input.exposure[1],
        input.exposure[2],
        input.temperature[0],
        input.temperature[1],
        input.temperature[2],
        input.tint[0],
        input.tint[1],
        input.tint[2]
      )
    return db.prepare('SELECT * FROM ai_profiles WHERE id = ?').get(info.lastInsertRowid) as ProfileRecord
  })

  ipcMain.handle('profiles:get-all', () => {
    const db = getDb()
    return db.prepare('SELECT * FROM ai_profiles ORDER BY created_at DESC').all() as ProfileRecord[]
  })

  ipcMain.handle('profiles:delete', (_e, id: number) => {
    getDb().prepare('DELETE FROM ai_profiles WHERE id = ?').run(id)
  })

  // Lets the wizard pick a .xmp preset file from disk.
  ipcMain.handle('profiles:pick-preset', async () => {
    const win = BrowserWindow.getFocusedWindow()
    const result = await dialog.showOpenDialog(win!, {
      properties: ['openFile'],
      filters: [{ name: 'Lightroom Preset', extensions: ['xmp'] }],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const file = result.filePaths[0]
    return { name: path.basename(file, '.xmp'), path: file, exists: fs.existsSync(file) }
  })
}
