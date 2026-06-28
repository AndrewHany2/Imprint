import { useCallback, useEffect, useRef, useState } from 'react'
import type { ImageRecord } from '@/types/image'
import type { EditAdjustment } from '@/types/edit'
import type { CropRect } from '@/lib/crop'
import type { GroupKey } from './SliderPanel'

interface Props {
  image: ImageRecord | null
  adj: EditAdjustment | null
  muted?: Set<GroupKey>
  crop?: CropRect
  straighten?: number
}

// A crop is "full frame" when it covers the whole image; we then skip the
// crop-frame wrapper entirely and render exactly as before.
function isFullCrop(c?: CropRect): boolean {
  if (!c) return true
  return c.x <= 1e-4 && c.y <= 1e-4 && c.w >= 1 - 1e-4 && c.h >= 1 - 1e-4
}

const MIN_SCALE = 1
const MAX_SCALE = 8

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

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export function PhotoViewer({ image, adj, muted, crop, straighten = 0 }: Props) {
  const [src, setSrc] = useState<string | null>(null)
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [comparing, setComparing] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)

  // Keep pan within the bounds of the scaled image so it can't be dragged away.
  const clampPan = useCallback((x: number, y: number, s: number) => {
    const c = containerRef.current
    const img = imgRef.current
    if (!c || !img) return { x, y }
    const maxX = Math.max(0, (img.clientWidth * s - c.clientWidth) / 2)
    const maxY = Math.max(0, (img.clientHeight * s - c.clientHeight) / 2)
    return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) }
  }, [])

  const resetView = useCallback(() => {
    setScale(1)
    setPan({ x: 0, y: 0 })
  }, [])

  // Load the image: thumbnail first for responsiveness, then the hi-res preview.
  useEffect(() => {
    let active = true
    setSrc(null)
    resetView()
    if (image?.thumbnail_path) {
      window.api.getThumbnail(image.thumbnail_path).then((d) => active && d && setSrc((s) => s ?? d))
    }
    if (image?.file_path) {
      window.api.getPreview(image.file_path).then((d) => active && d && setSrc(d))
    }
    return () => {
      active = false
    }
  }, [image?.thumbnail_path, image?.file_path, resetView])

  // Native, non-passive wheel listener so we can preventDefault and zoom toward
  // the cursor instead of scrolling the page.
  useEffect(() => {
    const c = containerRef.current
    if (!c) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = c.getBoundingClientRect()
      const cx = e.clientX - rect.left - rect.width / 2
      const cy = e.clientY - rect.top - rect.height / 2
      setScale((prev) => {
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
        const next = clamp(prev * factor, MIN_SCALE, MAX_SCALE)
        setPan((p) => {
          if (next === MIN_SCALE) return { x: 0, y: 0 }
          // Keep the content point under the cursor fixed across the zoom.
          const nx = cx - ((cx - p.x) * next) / prev
          const ny = cy - ((cy - p.y) * next) / prev
          return clampPan(nx, ny, next)
        })
        return next
      })
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [clampPan])

  // Hold `\` (or the Compare button) to peek the un-edited original.
  useEffect(() => {
    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')
    const down = (e: KeyboardEvent) => {
      if (e.key === '\\' && !isTyping(e.target)) {
        e.preventDefault()
        setComparing(true)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === '\\') setComparing(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (scale <= 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    const nx = drag.current.px + (e.clientX - drag.current.x)
    const ny = drag.current.py + (e.clientY - drag.current.y)
    setPan(clampPan(nx, ny, scale))
  }
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current) e.currentTarget.releasePointerCapture(e.pointerId)
    drag.current = null
  }

  // Toggle between fit-to-window and true 1:1 (native pixels). At fit, the image
  // is object-contained; 1:1 scales so one preview pixel maps to one screen pixel.
  const toggleZoom = () => {
    const img = imgRef.current
    if (!img) return
    if (scale > 1.001) {
      resetView()
      return
    }
    const ratio = img.clientWidth > 0 ? img.naturalWidth / img.clientWidth : 1
    setScale(clamp(ratio, MIN_SCALE, MAX_SCALE))
    setPan({ x: 0, y: 0 })
  }

  const zoomBy = (factor: number) => {
    setScale((prev) => {
      const next = clamp(prev * factor, MIN_SCALE, MAX_SCALE)
      if (next === MIN_SCALE) setPan({ x: 0, y: 0 })
      else setPan((p) => clampPan(p.x, p.y, next))
      return next
    })
  }

  if (!image) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-faint">
        Select an image to edit
      </div>
    )
  }

  const zoomed = scale > 1.001
  const cropped = !isFullCrop(crop) || straighten !== 0
  const filter = comparing ? 'none' : filterFor(adj, muted)
  const outerTransform = `translate(${pan.x}px, ${pan.y}px) scale(${scale})`
  const outerTransition = drag.current ? 'none' : 'transform 0.08s ease-out'

  return (
    <div
      ref={containerRef}
      className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onDoubleClick={toggleZoom}
      style={{ cursor: zoomed ? (drag.current ? 'grabbing' : 'grab') : 'default' }}
    >
      {src && !cropped ? (
        <img
          ref={imgRef}
          src={src}
          alt={image.filename}
          draggable={false}
          className="max-h-full max-w-full select-none object-contain"
          style={{
            filter,
            transform: outerTransform,
            transition: outerTransition,
          }}
        />
      ) : src && cropped && crop ? (
        // Cropped + straightened result. The outer wrapper carries zoom/pan so
        // those keep working on top of the crop. Inside it a frame whose aspect
        // matches the crop region clips overflow; the image is scaled to
        // 100/crop.w % width and offset by -crop.x so the crop fills the frame.
        <div
          className="flex max-h-full max-w-full items-center justify-center"
          style={{
            // Match the crop region's aspect ratio so object-contain-style
            // sizing keeps the framed result inside the viewport.
            aspectRatio: `${crop.w} / ${crop.h}`,
            width: crop.w >= crop.h ? '100%' : 'auto',
            height: crop.h > crop.w ? '100%' : 'auto',
            transform: outerTransform,
            transition: outerTransition,
          }}
        >
          <div className="relative h-full w-full overflow-hidden">
            <img
              ref={imgRef}
              src={src}
              alt={image.filename}
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: `${100 / crop.w}%`,
                height: `${100 / crop.h}%`,
                left: `${(-crop.x / crop.w) * 100}%`,
                top: `${(-crop.y / crop.h) * 100}%`,
                filter,
                transform: `rotate(${straighten}deg)`,
              }}
            />
          </div>
        </div>
      ) : (
        <div className="text-sm text-faint">{image.filename}</div>
      )}

      {/* Controls overlay */}
      {src && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[4px] border border-ink-600 bg-ink-800/85 px-1.5 py-1 text-xs text-paper backdrop-blur">
          <button
            onClick={() => zoomBy(1 / 1.25)}
            className="h-6 w-6 rounded-[3px] hover:bg-ink-600 disabled:opacity-40"
            disabled={!zoomed}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            onClick={toggleZoom}
            className="mono min-w-[3.5rem] rounded-[3px] px-2 py-0.5 text-center hover:bg-ink-600"
            title="Toggle fit / 1:1 (double-click photo)"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            onClick={() => zoomBy(1.25)}
            className="h-6 w-6 rounded-[3px] hover:bg-ink-600 disabled:opacity-40"
            disabled={scale >= MAX_SCALE}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            onClick={toggleZoom}
            className="ml-1 rounded-[3px] px-2 py-0.5 hover:bg-ink-600"
          >
            {zoomed ? 'Fit' : '1:1'}
          </button>
          <span className="mx-0.5 h-4 w-px bg-ink-600" />
          <button
            onPointerDown={() => setComparing(true)}
            onPointerUp={() => setComparing(false)}
            onPointerLeave={() => setComparing(false)}
            className={`rounded-[3px] px-2 py-0.5 hover:bg-ink-600 ${comparing ? 'bg-accent text-ink-900' : ''}`}
            title="Hold to see the original (or hold \\)"
          >
            {comparing ? 'Original' : 'Compare'}
          </button>
        </div>
      )}
    </div>
  )
}
