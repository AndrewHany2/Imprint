import { useLayoutEffect, useRef, useState } from 'react'
import {
  clampCrop,
  moveCrop,
  resizeCrop,
  type CropRect,
} from '@/lib/crop'

interface Props {
  src: string | null
  crop: CropRect
  straighten: number
  aspect: number | null
  onChange: (crop: CropRect) => void
  /** Reports the image's natural pixel aspect (w/h) once it has loaded. */
  onImageAspect?: (a: number) => void
}

type Handle = 'nw' | 'ne' | 'sw' | 'se'
type Mode = { kind: 'move' } | { kind: 'resize'; handle: Handle }

// The rendered (object-contain) image box within the container, in CSS pixels.
interface Box {
  left: number
  top: number
  width: number
  height: number
}

const HANDLES: { handle: Handle; cls: string; cursor: string }[] = [
  { handle: 'nw', cls: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2', cursor: 'nwse-resize' },
  { handle: 'ne', cls: 'right-0 top-0 translate-x-1/2 -translate-y-1/2', cursor: 'nesw-resize' },
  { handle: 'sw', cls: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2', cursor: 'nesw-resize' },
  { handle: 'se', cls: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2', cursor: 'nwse-resize' },
]

export function CropCanvas({ src, crop, straighten, aspect, onChange, onImageAspect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const [imgAspect, setImgAspect] = useState<number | null>(null)
  // Rendered image box; recomputed on layout changes so the overlay tracks it.
  const [box, setBox] = useState<Box | null>(null)

  // A pointer gesture in progress. We track the start crop + start pointer so
  // deltas are computed against the gesture origin (avoids drift accumulation).
  const drag = useRef<{
    mode: Mode
    startX: number
    startY: number
    startCrop: CropRect
    boxW: number
    boxH: number
  } | null>(null)

  const normRatio = aspect == null || imgAspect == null ? null : aspect / imgAspect

  // Compute the object-contain box of the image inside the container.
  const measure = () => {
    const c = containerRef.current
    if (!c || imgAspect == null) return
    const cw = c.clientWidth
    const ch = c.clientHeight
    if (cw <= 0 || ch <= 0) return
    const containerAspect = cw / ch
    let width: number
    let height: number
    if (imgAspect >= containerAspect) {
      // Width-limited.
      width = cw
      height = cw / imgAspect
    } else {
      height = ch
      width = ch * imgAspect
    }
    setBox({ left: (cw - width) / 2, top: (ch - height) / 2, width, height })
  }

  useLayoutEffect(() => {
    measure()
    const c = containerRef.current
    if (!c) return
    const ro = new ResizeObserver(() => measure())
    ro.observe(c)
    return () => ro.disconnect()
    // measure depends only on imgAspect; container size handled by observer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgAspect])

  const onImgLoad = () => {
    const img = imgRef.current
    if (!img || !img.naturalWidth || !img.naturalHeight) return
    const a = img.naturalWidth / img.naturalHeight
    setImgAspect(a)
    onImageAspect?.(a)
  }

  const beginDrag = (e: React.PointerEvent, mode: Mode) => {
    if (!box) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: crop,
      boxW: box.width,
      boxH: box.height,
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    // Pixel delta → normalized delta against the displayed image box.
    const dxNorm = (e.clientX - d.startX) / d.boxW
    const dyNorm = (e.clientY - d.startY) / d.boxH
    const next =
      d.mode.kind === 'move'
        ? moveCrop(d.startCrop, dxNorm, dyNorm)
        : resizeCrop(d.startCrop, d.mode.handle, dxNorm, dyNorm, normRatio)
    onChange(clampCrop(next))
  }

  const endDrag = (e: React.PointerEvent) => {
    if (drag.current) e.currentTarget.releasePointerCapture(e.pointerId)
    drag.current = null
  }

  // Crop rect placed within the rendered image box, in CSS pixels.
  const rectStyle = box
    ? {
        left: box.left + crop.x * box.width,
        top: box.top + crop.y * box.height,
        width: crop.w * box.width,
        height: crop.h * box.height,
      }
    : null

  if (!src) {
    return (
      <div className="flex flex-1 items-center justify-center bg-black text-sm text-faint">
        Loading…
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
    >
      <img
        ref={imgRef}
        src={src}
        alt="Crop preview"
        draggable={false}
        onLoad={onImgLoad}
        className="max-h-full max-w-full select-none object-contain"
        style={{ transform: `rotate(${straighten}deg)` }}
      />

      {rectStyle && (
        <>
          {/* Dim everything outside the crop rect. */}
          <div
            className="pointer-events-none absolute"
            style={{
              ...rectStyle,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
            }}
          />
          {/* The interactive crop frame. */}
          <div
            className="absolute cursor-move border border-paper/80"
            style={rectStyle}
            onPointerDown={(e) => beginDrag(e, { kind: 'move' })}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {/* Rule-of-thirds grid. */}
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/3 top-0 h-full w-px bg-paper/30" />
              <div className="absolute left-2/3 top-0 h-full w-px bg-paper/30" />
              <div className="absolute left-0 top-1/3 h-px w-full bg-paper/30" />
              <div className="absolute left-0 top-2/3 h-px w-full bg-paper/30" />
            </div>
            {/* Corner handles. */}
            {HANDLES.map(({ handle, cls, cursor }) => (
              <div
                key={handle}
                className={`absolute h-3.5 w-3.5 rounded-full border border-ink-900 bg-paper ${cls}`}
                style={{ cursor }}
                onPointerDown={(e) => beginDrag(e, { kind: 'resize', handle })}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
