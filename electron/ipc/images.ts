import { ipcMain, dialog, BrowserWindow } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import sharp from 'sharp'
import exifr from 'exifr'
import { getDb, getThumbsDir, getPreviewsDir } from '../db'
import type { ImageRecord } from '../types'

// Still-camera RAW formats recognized by LibRaw / dcraw / Adobe Camera Raw / ExifTool.
const RAW_EXT = [
  '.3fr', // Hasselblad
  '.ari', // Arri
  '.arw', '.srf', '.sr2', // Sony
  '.bay', // Casio
  '.cap', '.iiq', '.eip', // Phase One
  '.cr2', '.cr3', '.crw', // Canon
  '.dcs', '.dcr', '.drf', '.k25', '.kdc', // Kodak
  '.dng', // Adobe / universal (Leica, Google, Ricoh, etc.)
  '.erf', // Epson
  '.fff', // Imacon / Hasselblad
  '.gpr', // GoPro
  '.mef', // Mamiya
  '.mdc', // Minolta / Agfa
  '.mos', // Leaf
  '.mrw', // Minolta / Konica
  '.nef', '.nrw', // Nikon
  '.orf', // Olympus / OM System
  '.pef', '.ptx', // Pentax
  '.pxn', // Logitech
  '.raf', // Fujifilm
  '.raw', '.rw2', '.rwl', '.rwz', // Panasonic / Leica
  '.srw', // Samsung
  '.x3f', // Sigma
]
const JPEG_EXT = ['.jpg', '.jpeg']
const ALL_EXT = [...RAW_EXT, ...JPEG_EXT]
// File-dialog filter extensions (no leading dot), kept in sync with ALL_EXT.
const FILTER_EXT = ALL_EXT.map((e) => e.slice(1))

function walk(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full, out)
    } else if (ALL_EXT.includes(path.extname(entry.name).toLowerCase())) {
      out.push(full)
    }
  }
  return out
}

function fileTypeFor(ext: string): string {
  return RAW_EXT.includes(ext.toLowerCase()) ? 'RAW' : 'JPEG'
}

interface Dimensions {
  width: number | null
  height: number | null
  orientation: string | null
}

// Read pixel dimensions (sharp for JPEG, embedded EXIF for RAW) and derive a
// coarse Landscape/Portrait orientation for filtering.
async function getDimensions(filePath: string, ext: string): Promise<Dimensions> {
  let width: number | null = null
  let height: number | null = null
  try {
    if (JPEG_EXT.includes(ext)) {
      const meta = await sharp(filePath).metadata()
      // Honour the EXIF orientation when sharp reports a rotated frame.
      const rotated = meta.orientation != null && meta.orientation >= 5
      width = (rotated ? meta.height : meta.width) ?? null
      height = (rotated ? meta.width : meta.height) ?? null
    } else {
      const meta = await exifr.parse(filePath, ['ImageWidth', 'ImageHeight', 'ExifImageWidth', 'ExifImageHeight']).catch(() => null)
      width = meta?.ImageWidth ?? meta?.ExifImageWidth ?? null
      height = meta?.ImageHeight ?? meta?.ExifImageHeight ?? null
    }
  } catch {
    /* dimensions unavailable */
  }
  const orientation = width && height ? (width >= height ? 'Landscape' : 'Portrait') : null
  return { width, height, orientation }
}

// Most RAW files (incl. Canon CR3, which exifr can't reliably read) embed one
// or more full JPEG previews. Scan the bytes for JPEG segments (FFD8FF…FFD9)
// and return the largest — that's the highest-resolution embedded preview.
function extractEmbeddedJpeg(buf: Buffer): Buffer | null {
  const SOI = Buffer.from([0xff, 0xd8, 0xff])
  const EOI = Buffer.from([0xff, 0xd9])
  let best: Buffer | null = null
  let from = 0
  while (from < buf.length) {
    const start = buf.indexOf(SOI, from)
    if (start < 0) break
    const end = buf.indexOf(EOI, start + 3)
    if (end < 0) break
    const seg = buf.subarray(start, end + 2)
    if (!best || seg.length > best.length) best = seg
    from = end + 2
  }
  return best
}

async function makeThumbnail(filePath: string): Promise<string | null> {
  const ext = path.extname(filePath).toLowerCase()
  const hash = crypto.createHash('md5').update(filePath).digest('hex')
  const thumbPath = path.join(getThumbsDir(), `${hash}.jpg`)
  if (fs.existsSync(thumbPath)) return thumbPath

  try {
    // sharp can decode JPEG directly. For RAW it cannot, so try the embedded
    // preview via exifr; if unavailable, generate a neutral placeholder.
    if (JPEG_EXT.includes(ext)) {
      await sharp(filePath).rotate().resize(480, 480, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(thumbPath)
      return thumbPath
    }
    const preview = await exifr.thumbnail(filePath).catch(() => null)
    if (preview) {
      await sharp(Buffer.from(preview)).resize(480, 480, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(thumbPath)
      return thumbPath
    }
    // exifr couldn't read it (e.g. CR3) — pull the embedded JPEG from raw bytes.
    const embedded = extractEmbeddedJpeg(fs.readFileSync(filePath))
    if (embedded) {
      await sharp(embedded).rotate().resize(480, 480, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(thumbPath)
      return thumbPath
    }
  } catch {
    /* fall through to placeholder */
  }

  // Placeholder thumbnail so the grid still renders for undecodable RAW files.
  try {
    await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 42, g: 42, b: 42 } },
    })
      .jpeg()
      .toFile(thumbPath)
    return thumbPath
  } catch {
    return null
  }
}

// Largest edge (px) for editor previews. Big enough to look sharp on a 4K
// display without holding a full 24MP frame in memory per image.
const PREVIEW_MAX = 2560

// Generate (and cache) a high-resolution preview for the editor viewer. Unlike
// the 480px grid thumbnail, this targets PREVIEW_MAX so the editor renders the
// photo crisply. Returns the cached file path, or null if undecodable.
async function makePreview(filePath: string): Promise<string | null> {
  const ext = path.extname(filePath).toLowerCase()
  const hash = crypto.createHash('md5').update(filePath).digest('hex')
  const previewPath = path.join(getPreviewsDir(), `${hash}.jpg`)
  if (fs.existsSync(previewPath)) return previewPath

  // Never upscale: `withoutEnlargement` keeps small sources at native size.
  const resize = { width: PREVIEW_MAX, height: PREVIEW_MAX, fit: 'inside' as const, withoutEnlargement: true }

  try {
    if (JPEG_EXT.includes(ext)) {
      await sharp(filePath).rotate().resize(resize).jpeg({ quality: 88 }).toFile(previewPath)
      return previewPath
    }
    // RAW: prefer the largest embedded JPEG (often full-resolution) over
    // exifr.thumbnail, which only yields a small preview.
    const embedded = extractEmbeddedJpeg(fs.readFileSync(filePath))
    if (embedded) {
      await sharp(embedded).rotate().resize(resize).jpeg({ quality: 88 }).toFile(previewPath)
      return previewPath
    }
    const preview = await exifr.thumbnail(filePath).catch(() => null)
    if (preview) {
      await sharp(Buffer.from(preview)).resize(resize).jpeg({ quality: 88 }).toFile(previewPath)
      return previewPath
    }
  } catch {
    /* undecodable — caller falls back to the thumbnail */
  }
  return null
}

// Thin accessor so other IPC modules (e.g. export) can obtain a decodable
// source for a RAW file (its cached embedded-JPEG preview) without duplicating
// the embedded-JPEG extraction logic. Returns the cached preview path or null.
export async function resolvePreviewPath(filePath: string): Promise<string | null> {
  return makePreview(filePath)
}

// Sessions currently having their thumbnails generated, to avoid double work.
const generating = new Set<number>()

async function queueThumbnails(sessionId: number) {
  if (generating.has(sessionId)) return
  generating.add(sessionId)
  try {
    const db = getDb()
    const pending = db
      .prepare('SELECT id, file_path FROM images WHERE session_id = ? AND thumbnail_path IS NULL')
      .all(sessionId) as { id: number; file_path: string }[]
    const setThumb = db.prepare('UPDATE images SET thumbnail_path = ? WHERE id = ?')

    for (const row of pending) {
      const thumb = await makeThumbnail(row.file_path)
      if (thumb) {
        setThumb.run(thumb, row.id)
        for (const w of BrowserWindow.getAllWindows()) {
          w.webContents.send('images:thumbnail-ready', { id: row.id, thumbnail_path: thumb })
        }
      }
    }
  } finally {
    generating.delete(sessionId)
  }
}

// Sessions currently having metadata extracted.
const metaGenerating = new Set<number>()

// Extract EXIF capture date + pixel dimensions for any image still missing
// them, streaming each result to the renderer. Detached like the thumbnail
// queue, so import-folder returns instantly instead of blocking on a serial
// per-file EXIF scan.
async function queueMetadata(sessionId: number) {
  if (metaGenerating.has(sessionId)) return
  metaGenerating.add(sessionId)
  try {
    const db = getDb()
    const pending = db
      .prepare('SELECT id, file_path FROM images WHERE session_id = ? AND width IS NULL')
      .all(sessionId) as { id: number; file_path: string }[]
    const upd = db.prepare(
      'UPDATE images SET orientation = ?, width = ?, height = ?, captured_at = ? WHERE id = ?'
    )
    for (const row of pending) {
      const ext = path.extname(row.file_path).toLowerCase()
      let captured: string | null = null
      try {
        const meta = await exifr.parse(row.file_path, ['DateTimeOriginal']).catch(() => null)
        if (meta?.DateTimeOriginal) captured = new Date(meta.DateTimeOriginal).toISOString()
      } catch {
        /* ignore metadata read errors */
      }
      const { width, height, orientation } = await getDimensions(row.file_path, ext)
      upd.run(orientation, width, height, captured, row.id)
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send('images:metadata-ready', {
          id: row.id,
          orientation,
          width,
          height,
          captured_at: captured,
        })
      }
    }
  } finally {
    metaGenerating.delete(sessionId)
  }
}

export function registerImageIpc() {
  ipcMain.handle('images:pick-folder', async () => {
    const win = BrowserWindow.getFocusedWindow()
    // Allow selecting a folder OR individual RAW/JPEG files (multi-select).
    // Filters keep supported photos selectable; everything else is greyed out.
    const result = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory', 'openFile', 'multiSelections'],
      filters: [{ name: 'Photos', extensions: FILTER_EXT }],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths
  })

  ipcMain.handle('images:import-folder', async (_e, paths: string | string[]) => {
    const db = getDb()

    const inputs = Array.isArray(paths) ? paths : [paths]
    const isDir = (p: string) => {
      try {
        return fs.statSync(p).isDirectory()
      } catch {
        return false
      }
    }

    // Expand any selected directories; keep individually-picked files.
    const fileSet = new Set<string>()
    for (const p of inputs) {
      if (isDir(p)) {
        for (const f of walk(p)) fileSet.add(f)
      } else if (ALL_EXT.includes(path.extname(p).toLowerCase())) {
        fileSet.add(p)
      }
    }
    const files = [...fileSet]

    // Session folder: the first picked directory, else the parent of the files.
    const folderPath = inputs.find(isDir) ?? (files[0] ? path.dirname(files[0]) : inputs[0])

    let session = db
      .prepare('SELECT id FROM sessions WHERE folder_path = ?')
      .get(folderPath) as { id: number } | undefined
    if (!session) {
      const info = db
        .prepare('INSERT INTO sessions (name, folder_path) VALUES (?, ?)')
        .run(path.basename(folderPath), folderPath)
      session = { id: Number(info.lastInsertRowid) }
    }
    const sessionId = session.id

    // Cheap, synchronous insert of the file list; EXIF metadata and dimensions
    // are filled in afterwards by the background queue.
    const insert = db.prepare(
      `INSERT OR IGNORE INTO images (session_id, file_path, filename, file_type)
       VALUES (?, ?, ?, ?)`
    )
    const insertAll = db.transaction(() => {
      for (const file of files) {
        insert.run(sessionId, file, path.basename(file), fileTypeFor(path.extname(file)))
      }
    })
    insertAll()

    // Return immediately; extract metadata and generate thumbnails in the
    // background, streaming each completed item to the renderer so a large
    // import never blocks the UI.
    queueMetadata(sessionId)
    queueThumbnails(sessionId)

    return { sessionId, count: files.length }
  })

  ipcMain.handle('images:get-all', (_e, sessionId: number) => {
    const db = getDb()
    const rows = db
      .prepare('SELECT * FROM images WHERE session_id = ? ORDER BY filename')
      .all(sessionId) as ImageRecord[]
    // Resume thumbnail generation if a prior import was interrupted.
    if (rows.some((r) => r.thumbnail_path == null)) queueThumbnails(sessionId)
    if (rows.some((r) => r.width == null)) queueMetadata(sessionId)
    return rows
  })

  ipcMain.handle('images:get-thumbnail', (_e, imagePath: string) => {
    try {
      const buf = fs.readFileSync(imagePath)
      return `data:image/jpeg;base64,${buf.toString('base64')}`
    } catch {
      return null
    }
  })

  // Return a high-res editor preview for the original file, as a data URL.
  // Generated on demand and cached; falls back to null so the renderer can
  // keep showing the small thumbnail.
  ipcMain.handle('images:get-preview', async (_e, filePath: string) => {
    try {
      const previewPath = await makePreview(filePath)
      if (!previewPath) return null
      const buf = fs.readFileSync(previewPath)
      return `data:image/jpeg;base64,${buf.toString('base64')}`
    } catch {
      return null
    }
  })

  ipcMain.handle('images:latest-session', () => {
    const db = getDb()
    const row = db
      .prepare('SELECT id, folder_path FROM sessions ORDER BY created_at DESC LIMIT 1')
      .get() as { id: number; folder_path: string } | undefined
    return row ?? null
  })
}
