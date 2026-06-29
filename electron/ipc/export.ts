import { ipcMain, BrowserWindow, dialog } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { getDb } from '../db'
import { mapWithConcurrency } from '../ai/applyProfile'
import { resolvePreviewPath } from './images'
import { HSL_KEYS, hslCrsName, type EditAdjustment } from '../types'

export interface ExportOptions {
  dir: string
  format: 'jpeg' | 'png'
  quality: number
  resizeLongEdge: number | null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

const JPEG_EXT = ['.jpg', '.jpeg']

// A complete neutral adjustment row for images with no saved edits.
function neutralAdjustment(imageId: number): EditAdjustment {
  const hsl = Object.fromEntries(HSL_KEYS.map((k) => [k, 0]))
  return {
    image_id: imageId,
    profile_id: null,
    temperature: 5500,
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
  } as EditAdjustment
}

function fmt(n: number, signed = false): string {
  const rounded = Math.round(n * 100) / 100
  if (signed && rounded > 0) return `+${rounded}`
  return `${rounded}`
}

// Exposure2012 is conventionally written with two decimals (e.g. +0.60).
function fmtExposure(n: number): string {
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(2)}`
}

function buildHslLines(adj: EditAdjustment): string {
  return HSL_KEYS.map((k) => `      crs:${hslCrsName(k)}='${fmt(adj[k])}'`).join('\n')
}

// Adobe crs crop: Top/Left/Bottom/Right as 0..1 fractions, CropAngle in degrees.
// Only emitted when the crop differs from full-frame or there is a straighten.
function buildCropLines(adj: EditAdjustment): string {
  const isDefault =
    adj.crop_x === 0 && adj.crop_y === 0 && adj.crop_w === 1 && adj.crop_h === 1
  if (isDefault && adj.straighten === 0) return ''
  const left = adj.crop_x
  const top = adj.crop_y
  const right = adj.crop_x + adj.crop_w
  const bottom = adj.crop_y + adj.crop_h
  // Lightroom's CropAngle is counter-clockwise-positive; our straighten is clockwise-positive.
  const angle = -adj.straighten
  return `
      crs:HasCrop='True'
      crs:CropTop='${fmt(top)}'
      crs:CropLeft='${fmt(left)}'
      crs:CropBottom='${fmt(bottom)}'
      crs:CropRight='${fmt(right)}'
      crs:CropAngle='${fmt(angle)}'`
}

function buildXmp(adj: EditAdjustment): string {
  return `<?xpacket begin='' id='W5M0MpCehiHzreSzNTczkc9d'?>
<x:xmpmeta xmlns:x='adobe:ns:meta/'>
  <rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'>
    <rdf:Description rdf:about=''
      xmlns:crs='http://ns.adobe.com/camera-raw-settings/1.0/'
      crs:Temperature='${fmt(adj.temperature)}'
      crs:Tint='${fmt(adj.tint)}'
      crs:Exposure2012='${fmtExposure(adj.exposure)}'
      crs:Contrast2012='${fmt(adj.contrast, true)}'
      crs:Highlights2012='${fmt(adj.highlights, true)}'
      crs:Shadows2012='${fmt(adj.shadows, true)}'
      crs:Whites2012='${fmt(adj.whites, true)}'
      crs:Blacks2012='${fmt(adj.blacks, true)}'
      crs:Texture='${fmt(adj.texture, true)}'
      crs:Clarity2012='${fmt(adj.clarity, true)}'
      crs:Dehaze='${fmt(adj.dehaze, true)}'
      crs:Vibrance='${fmt(adj.vibrance, true)}'
      crs:Saturation='${fmt(adj.saturation, true)}'
${buildHslLines(adj)}${buildCropLines(adj)}
    />
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end='w'?>`
}

export function registerExportIpc() {
  ipcMain.handle('export:xmp', (_e, sessionId: number) => {
    const db = getDb()
    const images = db
      .prepare('SELECT id, file_path FROM images WHERE session_id = ?')
      .all(sessionId) as { id: number; file_path: string }[]

    let exported = 0
    const failures: string[] = []
    const markExported = db.prepare('UPDATE edit_adjustments SET exported = 1 WHERE image_id = ?')

    for (const img of images) {
      const adj =
        (db.prepare('SELECT * FROM edit_adjustments WHERE image_id = ?').get(img.id) as
          | EditAdjustment
          | undefined) ?? neutralAdjustment(img.id)

      const parsed = path.parse(img.file_path)
      const sidecar = path.join(parsed.dir, `${parsed.name}.xmp`)
      try {
        fs.writeFileSync(sidecar, buildXmp(adj), 'utf-8')
        markExported.run(img.id)
        exported++
      } catch (err) {
        failures.push(`${img.file_path}: ${(err as Error).message}`)
      }
    }

    return { exported, total: images.length, failures }
  })

  // Pick an output directory for rendered exports.
  ipcMain.handle('export:pick-dir', async () => {
    const win = BrowserWindow.getFocusedWindow()
    const res = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] })
    return res.canceled || !res.filePaths[0] ? null : res.filePaths[0]
  })

  // Render every image in the session with its adjustments baked into the
  // pixels and write JPEG/PNG files to opts.dir.
  ipcMain.handle('export:images', async (_e, sessionId: number, opts: ExportOptions) => {
    const db = getDb()
    const images = db
      .prepare('SELECT id, file_path FROM images WHERE session_id = ?')
      .all(sessionId) as { id: number; file_path: string }[]

    const markExported = db.prepare('UPDATE edit_adjustments SET exported = 1 WHERE image_id = ?')
    const getAdj = db.prepare('SELECT * FROM edit_adjustments WHERE image_id = ?')

    const failures: string[] = []
    let exported = 0
    let done = 0
    const total = images.length
    // Throttle progress: emit roughly every 1% of the batch, plus a final exact one.
    const step = Math.max(1, Math.floor(total / 100))

    const emitProgress = () => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send('export:progress', { done, total })
      }
    }

    const outExt = opts.format === 'png' ? '.png' : '.jpg'
    const concurrency = Math.max(4, Math.min(os.cpus().length, 8))

    await mapWithConcurrency(images, concurrency, async (img) => {
      try {
        const ext = path.extname(img.file_path).toLowerCase()
        // JPEG: render from the full-resolution original. RAW: render from the
        // cached embedded-JPEG preview (sharp can't decode most RAW directly).
        let src: string | null = img.file_path
        if (!JPEG_EXT.includes(ext)) {
          src = await resolvePreviewPath(img.file_path)
        }
        if (!src || !fs.existsSync(src)) {
          failures.push(`${img.file_path}: no decodable source`)
          return
        }

        const adj = (getAdj.get(img.id) as EditAdjustment | undefined) ?? neutralAdjustment(img.id)

        // Pipeline order: straighten -> crop -> develop -> resize -> encode.
        const straighten = adj.straighten ?? 0
        const rotateArgs: [number, sharp.RotateOptions?] =
          straighten !== 0 ? [straighten, { background: { r: 0, g: 0, b: 0 } }] : [0]

        // Learn the rotated frame's pixel dims so crop fractions map correctly.
        // sharp's metadata after .rotate(angle) does NOT reflect an arbitrary
        // (non-multiple-of-90) rotation, so we read the rotated raw buffer's
        // info — the authoritative post-rotation width/height.
        let W: number
        let H: number
        if (straighten !== 0) {
          const probe = await sharp(src).rotate(...rotateArgs).raw().toBuffer({ resolveWithObject: true })
          W = probe.info.width
          H = probe.info.height
        } else {
          const meta = await sharp(src).rotate().metadata()
          W = meta.width ?? 1
          H = meta.height ?? 1
        }

        let pipeline = straighten !== 0 ? sharp(src).rotate(...rotateArgs) : sharp(src).rotate()

        // crop: only when not full-frame. Clamp so the extract stays in bounds.
        const isFullCrop = adj.crop_x <= 0 && adj.crop_y <= 0 && adj.crop_w >= 1 && adj.crop_h >= 1
        if (!isFullCrop) {
          const left = clamp(Math.round(adj.crop_x * W), 0, W - 1)
          const top = clamp(Math.round(adj.crop_y * H), 0, H - 1)
          const width = clamp(Math.max(1, Math.round(adj.crop_w * W)), 1, W - left)
          const height = clamp(Math.max(1, Math.round(adj.crop_h * H)), 1, H - top)
          pipeline = pipeline.extract({ left, top, width, height })
        }

        // develop: deliberate approximations that mirror PhotoViewer.filterFor so
        // the export matches the live preview. The remaining tone sliders
        // (highlights/shadows/whites/blacks/texture/clarity/dehaze) and HSL are
        // NOT baked in this first pass.
        const be = 1 + adj.exposure * 0.15
        const cs = 1 + adj.contrast / 100
        const w = clamp((adj.temperature - 5500) / 12000, -0.4, 0.4)
        const a = be * cs
        const aR = a * (1 + w)
        const aG = a
        const aB = a * (1 - w)
        const intercept = 128 * (1 - cs)
        pipeline = pipeline
          .removeAlpha()
          .linear([aR, aG, aB], [intercept, intercept, intercept])
          .modulate({ saturation: Math.max(0, 1 + (adj.saturation + adj.vibrance / 2) / 100) })

        if (opts.resizeLongEdge != null) {
          pipeline = pipeline.resize(opts.resizeLongEdge, opts.resizeLongEdge, {
            fit: 'inside',
            withoutEnlargement: true,
          })
        }

        pipeline =
          opts.format === 'png'
            ? pipeline.png()
            : pipeline.jpeg({ quality: clamp(opts.quality, 1, 100) })

        const name = path.parse(img.file_path).name
        let outPath = path.join(opts.dir, name + outExt)
        // Never overwrite the original (e.g. exporting JPEGs back into their folder).
        if (path.resolve(outPath) === path.resolve(img.file_path)) {
          outPath = path.join(opts.dir, `${name}-edited${outExt}`)
        }

        await pipeline.toFile(outPath)
        markExported.run(img.id)
        exported++
      } catch (err) {
        failures.push(`${img.file_path}: ${(err as Error).message}`)
      } finally {
        done++
        if (done % step === 0) emitProgress()
      }
    })

    // Final exact progress emit.
    emitProgress()

    return { exported, total: images.length, failures, dir: opts.dir }
  })
}
