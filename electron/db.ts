import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import { HSL_KEYS } from './types'

let db: Database.Database

const HSL_COLUMNS = HSL_KEYS.map((k) => `  ${k} REAL DEFAULT 0`).join(',\n')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  folder_path TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER REFERENCES sessions(id),
  file_path TEXT UNIQUE,
  filename TEXT,
  file_type TEXT,
  orientation TEXT,
  width INTEGER,
  height INTEGER,
  captured_at DATETIME,
  thumbnail_path TEXT,
  culled INTEGER DEFAULT 0,
  star_rating INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ai_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  type TEXT,
  preset_name TEXT,
  base_preset TEXT,
  profile_type TEXT,
  exposure_1 REAL DEFAULT 0,
  exposure_2 REAL DEFAULT 0,
  exposure_3 REAL DEFAULT 0,
  temperature_1 REAL DEFAULT 0,
  temperature_2 REAL DEFAULT 0,
  temperature_3 REAL DEFAULT 0,
  tint_1 REAL DEFAULT 0,
  tint_2 REAL DEFAULT 0,
  tint_3 REAL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS edit_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER REFERENCES images(id),
  profile_id INTEGER REFERENCES ai_profiles(id),
  temperature REAL DEFAULT 0,
  tint REAL DEFAULT 0,
  exposure REAL DEFAULT 0,
  contrast REAL DEFAULT 0,
  highlights REAL DEFAULT 0,
  shadows REAL DEFAULT 0,
  whites REAL DEFAULT 0,
  blacks REAL DEFAULT 0,
  texture REAL DEFAULT 0,
  clarity REAL DEFAULT 0,
  dehaze REAL DEFAULT 0,
  vibrance REAL DEFAULT 0,
  saturation REAL DEFAULT 0,
${HSL_COLUMNS},
  crop_x REAL DEFAULT 0,
  crop_y REAL DEFAULT 0,
  crop_w REAL DEFAULT 1,
  crop_h REAL DEFAULT 1,
  straighten REAL DEFAULT 0,
  source TEXT DEFAULT 'user',
  exported INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(image_id)
);
`

// Add any columns introduced after a user's DB was first created (idempotent).
function migrate(database: Database.Database) {
  const existing = new Set(
    (database.prepare('PRAGMA table_info(edit_adjustments)').all() as { name: string }[]).map(
      (c) => c.name
    )
  )
  for (const key of HSL_KEYS) {
    if (!existing.has(key)) {
      database.exec(`ALTER TABLE edit_adjustments ADD COLUMN ${key} REAL DEFAULT 0`)
    }
  }
  if (!existing.has('source')) {
    database.exec(`ALTER TABLE edit_adjustments ADD COLUMN source TEXT DEFAULT 'user'`)
  }

  for (const col of ['crop_x', 'crop_y', 'straighten']) {
    if (!existing.has(col)) database.exec(`ALTER TABLE edit_adjustments ADD COLUMN ${col} REAL DEFAULT 0`)
  }
  for (const col of ['crop_w', 'crop_h']) {
    if (!existing.has(col)) database.exec(`ALTER TABLE edit_adjustments ADD COLUMN ${col} REAL DEFAULT 1`)
  }

  const profileCols = new Set(
    (database.prepare('PRAGMA table_info(ai_profiles)').all() as { name: string }[]).map((c) => c.name)
  )
  if (!profileCols.has('base_preset')) {
    database.exec('ALTER TABLE ai_profiles ADD COLUMN base_preset TEXT')
  }
}

export function getDb(): Database.Database {
  if (!db) {
    const dataDir = app.getPath('userData')
    fs.mkdirSync(dataDir, { recursive: true })
    const dbPath = path.join(dataDir, 'aftershoot-clone.db')
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    db.exec(SCHEMA)
    migrate(db)
  }
  return db
}

export function getThumbsDir(): string {
  const dir = path.join(app.getPath('userData'), 'thumbnails')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

// High-resolution previews for the editor viewer (kept separate from the small
// grid thumbnails so the editor renders crisp instead of an upscaled 480px tile).
export function getPreviewsDir(): string {
  const dir = path.join(app.getPath('userData'), 'previews')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}
