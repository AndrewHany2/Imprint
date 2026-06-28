/**
 * Pure, dependency-free crop-geometry helpers.
 *
 * A crop rect is expressed as fractions of the image:
 *   x, y = top-left corner (0..1)
 *   w, h = size (0..1)
 *
 * Every function returns a rect kept inside the unit square [0,1] on both axes
 * with strictly positive w,h. No I/O, no globals, no side effects.
 */

export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * UI aspect-ratio presets. `ratio` is output width/height in PIXELS.
 * `null` means freeform (no locked ratio).
 */
export const ASPECTS: { label: string; ratio: number | null }[] = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:5', ratio: 4 / 5 },
  { label: '5:4', ratio: 5 / 4 },
  { label: '3:2', ratio: 3 / 2 },
  { label: '2:3', ratio: 2 / 3 },
  { label: '16:9', ratio: 16 / 9 },
]

/** Smallest allowed width/height; also the floor that prevents zero-size rects. */
const EPS = 1e-4

/** Coerce a value to a finite number, falling back to `fallback` for NaN/Infinity. */
function finite(n: number, fallback: number): number {
  return Number.isFinite(n) ? n : fallback
}

/** Clamp `n` into [lo, hi]. */
function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n
}

/** The full-frame crop covering the entire image. */
export function fullCrop(): CropRect {
  return { x: 0, y: 0, w: 1, h: 1 }
}

/**
 * Clamp a (possibly garbage) rect into [0,1] on both axes with a minimum size
 * of EPS. Guarantees finite, in-bounds output with w,h > 0.
 */
export function clampCrop(r: CropRect): CropRect {
  // Sanitize inputs: any NaN/Infinity collapses to a safe default.
  let w = finite(r.w, EPS)
  let h = finite(r.h, EPS)
  let x = finite(r.x, 0)
  let y = finite(r.y, 0)

  // Size must be positive and can be at most the full extent.
  w = clamp(w, EPS, 1)
  h = clamp(h, EPS, 1)

  // Position must keep the rect fully inside [0,1].
  x = clamp(x, 0, 1 - w)
  y = clamp(y, 0, 1 - h)

  return { x, y, w, h }
}

/**
 * Largest centered crop with the given PIXEL aspect `ratio`, for an image whose
 * pixel aspect (width/height) is `imgAspect`.
 *
 * In normalized space the rect's w/h equals `k = ratio / imgAspect`.
 *   - k >= 1 => width-limited: w = 1, h = 1/k
 *   - k <  1 => height-limited: h = 1, w = k
 * Then center within the unit square.
 */
export function maxCenteredCrop(ratio: number, imgAspect: number): CropRect {
  const k = ratio / imgAspect
  let w: number
  let h: number
  if (!Number.isFinite(k) || k <= 0) {
    // Degenerate input: fall back to full frame.
    w = 1
    h = 1
  } else if (k >= 1) {
    w = 1
    h = 1 / k
  } else {
    h = 1
    w = k
  }
  const x = (1 - w) / 2
  const y = (1 - h) / 2
  return clampCrop({ x, y, w, h })
}

/** Move the rect by (dx,dy), clamped so it stays fully in bounds. */
export function moveCrop(r: CropRect, dx: number, dy: number): CropRect {
  // Preserve size; only the position may be clamped.
  const x = clamp(r.x + dx, 0, 1 - r.w)
  const y = clamp(r.y + dy, 0, 1 - r.h)
  return clampCrop({ x, y, w: r.w, h: r.h })
}

/**
 * Resize by dragging one corner `handle` by (dx,dy). The opposite corner stays
 * anchored.
 *
 * Free mode (normRatio === null): the dragged corner moves by (dx,dy); x,y,w,h
 * are recomputed from the moved corner and the fixed opposite corner.
 *
 * Locked-ratio mode (normRatio non-null): normRatio is the desired w/h in
 * normalized space (= pixel ratio / imgAspect). Rule:
 *   1. Compute the new width from the horizontal drag of the dragged corner.
 *   2. Derive height from width: h = w / normRatio.
 *   3. Expand from the anchored corner; if the rect would leave [0,1] on either
 *      axis, shrink the limiting axis to fit and shrink the other axis in
 *      proportion so the w/h ratio is preserved exactly.
 *
 * Always clampCrop'd; keeps w,h > EPS.
 */
export function resizeCrop(
  r: CropRect,
  handle: 'nw' | 'ne' | 'sw' | 'se',
  dx: number,
  dy: number,
  normRatio: number | null
): CropRect {
  // Which edges does this handle move? Anchor is the opposite corner.
  const movesLeft = handle === 'nw' || handle === 'sw'
  const movesTop = handle === 'nw' || handle === 'ne'

  // Anchored corner coordinates (the corner that does NOT move).
  const anchorX = movesLeft ? r.x + r.w : r.x
  const anchorY = movesTop ? r.y + r.h : r.y

  // The dragged corner, after applying the delta.
  const dragX = (movesLeft ? r.x : r.x + r.w) + dx
  const dragY = (movesTop ? r.y : r.y + r.h) + dy

  if (normRatio === null) {
    // --- Free mode: rect spans anchor <-> dragged corner on each axis. ---
    let x = Math.min(anchorX, dragX)
    let y = Math.min(anchorY, dragY)
    let w = Math.abs(dragX - anchorX)
    let h = Math.abs(dragY - anchorY)
    // Guard against zero/negative size before clamping.
    if (w < EPS) {
      w = EPS
      // Keep anchored edge fixed: if the left edge moved, push x back.
      if (movesLeft) x = anchorX - w
      else x = anchorX
    }
    if (h < EPS) {
      h = EPS
      if (movesTop) y = anchorY - h
      else y = anchorY
    }
    return clampCrop({ x, y, w, h })
  }

  // --- Locked-ratio mode. ---
  const ratio = normRatio > 0 ? normRatio : 1

  // 1. New width is driven by the horizontal drag of the dragged corner.
  let w = Math.max(Math.abs(dragX - anchorX), EPS)
  // 2. Height follows from the locked ratio.
  let h = w / ratio

  // 3. Clamp so the rect, expanding from the anchored corner, stays in bounds.
  //    Available room from the anchor toward the dragged direction:
  const availX = movesLeft ? anchorX : 1 - anchorX
  const availY = movesTop ? anchorY : 1 - anchorY
  if (w > availX) {
    w = availX
    h = w / ratio
  }
  if (h > availY) {
    h = availY
    w = h * ratio
  }
  // Floor to epsilon while preserving ratio.
  if (w < EPS || h < EPS) {
    w = Math.max(w, EPS)
    h = w / ratio
  }

  // Position the rect relative to the anchored corner.
  const x = movesLeft ? anchorX - w : anchorX
  const y = movesTop ? anchorY - h : anchorY

  return clampCrop({ x, y, w, h })
}
