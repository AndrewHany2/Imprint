import { useEffect, useState } from 'react'
import type { ImageRecord } from '@/types/image'
import type { EditAdjustment } from '@/types/edit'
import type { GroupKey } from './SliderPanel'

interface Props {
  image: ImageRecord | null
  adj: EditAdjustment | null
  muted?: Set<GroupKey>
}

// Approximate the adjustments with CSS filters so edits give live visual
// feedback. Groups toggled off via their eye are dropped from the preview.
function filterFor(adj: EditAdjustment | null, muted?: Set<GroupKey>): string {
  if (!adj) return 'none'
  const on = (g: GroupKey) => !muted?.has(g)
  const exposure = on('light') ? adj.exposure : 0
  const contrastV = on('light') ? adj.contrast : 0
  const sat = on('presence') ? adj.saturation + adj.vibrance / 2 : 0
  const temp = on('whiteBalance') ? adj.temperature : 5500
  const brightness = 1 + exposure * 0.15
  const contrast = 1 + contrastV / 100
  const saturate = 1 + sat / 100
  const warmth = (temp - 5500) / 12000
  const sepia = Math.min(0.4, Math.max(0, warmth))
  return `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) sepia(${sepia})`
}

export function PhotoViewer({ image, adj, muted }: Props) {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setSrc(null)
    // Show the small thumbnail instantly for responsiveness, then swap in the
    // high-resolution preview (generated on demand) so the editor isn't an
    // upscaled, pixelated 480px tile.
    if (image?.thumbnail_path) {
      window.api.getThumbnail(image.thumbnail_path).then((d) => active && d && setSrc((s) => s ?? d))
    }
    if (image?.file_path) {
      window.api.getPreview(image.file_path).then((d) => active && d && setSrc(d))
    }
    return () => {
      active = false
    }
  }, [image?.thumbnail_path, image?.file_path])

  if (!image) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-faint">
        Select an image to edit
      </div>
    )
  }

  return (
    <div className="flex flex-1 items-center justify-center overflow-hidden bg-black p-6">
      {src ? (
        <img
          src={src}
          alt={image.filename}
          className="max-h-full max-w-full object-contain"
          style={{ filter: filterFor(adj, muted) }}
        />
      ) : (
        <div className="text-sm text-faint">{image.filename}</div>
      )}
    </div>
  )
}
