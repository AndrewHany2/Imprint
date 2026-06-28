import { ipcMain } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { getDb } from '../db'
import { HSL_KEYS, hslCrsName, type EditAdjustment } from '../types'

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
${buildHslLines(adj)}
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

    const fallback = (imageId: number): EditAdjustment => {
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
        ...hsl,
      } as EditAdjustment
    }

    for (const img of images) {
      const adj =
        (db.prepare('SELECT * FROM edit_adjustments WHERE image_id = ?').get(img.id) as
          | EditAdjustment
          | undefined) ?? fallback(img.id)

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
}
