import { ipcMain } from 'electron'
import { getDb } from '../db'

// Mock AI culling: assign a random score per image and mark the top ~40% as
// selected (culled=1), the rest as rejected (culled=-1).
export function registerCullingIpc() {
  ipcMain.handle('culling:run', (_e, sessionId: number) => {
    const db = getDb()
    const rows = db
      .prepare('SELECT id FROM images WHERE session_id = ?')
      .all(sessionId) as { id: number }[]

    const scored = rows
      .map((r) => ({ id: r.id, score: Math.random() }))
      .sort((a, b) => b.score - a.score)

    const keepCount = Math.round(scored.length * 0.4)
    const update = db.prepare('UPDATE images SET culled = ? WHERE id = ?')
    const tx = db.transaction(() => {
      scored.forEach((row, i) => update.run(i < keepCount ? 1 : -1, row.id))
    })
    tx()

    return { total: scored.length, selected: keepCount, rejected: scored.length - keepCount }
  })

  ipcMain.handle('culling:set-rating', (_e, imageId: number, rating: number) => {
    getDb().prepare('UPDATE images SET star_rating = ? WHERE id = ?').run(rating, imageId)
  })

  ipcMain.handle('culling:set-cull', (_e, imageId: number, value: number) => {
    getDb().prepare('UPDATE images SET culled = ? WHERE id = ?').run(value, imageId)
  })
}
