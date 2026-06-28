import { describe, it, expect } from 'vitest'
import {
  ASPECTS,
  fullCrop,
  clampCrop,
  maxCenteredCrop,
  moveCrop,
  resizeCrop,
  type CropRect,
} from './crop'

const isFinitePositive = (n: number) => Number.isFinite(n) && n > 0

function expectInBounds(r: CropRect) {
  expect(r.x).toBeGreaterThanOrEqual(0)
  expect(r.y).toBeGreaterThanOrEqual(0)
  expect(isFinitePositive(r.w)).toBe(true)
  expect(isFinitePositive(r.h)).toBe(true)
  expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9)
  expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9)
}

describe('ASPECTS', () => {
  it('starts with Free (null ratio) and includes 16:9', () => {
    expect(ASPECTS[0]).toEqual({ label: 'Free', ratio: null })
    const sixteenNine = ASPECTS.find((a) => a.label === '16:9')
    expect(sixteenNine?.ratio).toBeCloseTo(16 / 9, 10)
  })
})

describe('fullCrop', () => {
  it('returns the whole image', () => {
    expect(fullCrop()).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
})

describe('clampCrop', () => {
  it('returns an in-bounds rect unchanged (within tolerance)', () => {
    const r = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }
    const c = clampCrop(r)
    expect(c.x).toBeCloseTo(0.1, 10)
    expect(c.y).toBeCloseTo(0.2, 10)
    expect(c.w).toBeCloseTo(0.3, 10)
    expect(c.h).toBeCloseTo(0.4, 10)
  })

  it('pulls an out-of-bounds rect back into [0,1]', () => {
    const c = clampCrop({ x: -0.5, y: -0.3, w: 2, h: 2 })
    expectInBounds(c)
  })

  it('handles a rect pushed past the far edge', () => {
    const c = clampCrop({ x: 0.9, y: 0.95, w: 0.5, h: 0.5 })
    expectInBounds(c)
  })

  it('never returns NaN or negative/zero size', () => {
    const c = clampCrop({ x: NaN, y: NaN, w: NaN, h: NaN })
    expect(Number.isNaN(c.x)).toBe(false)
    expect(Number.isNaN(c.y)).toBe(false)
    expectInBounds(c)
  })

  it('coerces zero/negative size up to a positive epsilon', () => {
    const c = clampCrop({ x: 0.5, y: 0.5, w: 0, h: -1 })
    expect(isFinitePositive(c.w)).toBe(true)
    expect(isFinitePositive(c.h)).toBe(true)
    expectInBounds(c)
  })
})

describe('maxCenteredCrop', () => {
  it('square image, ratio 1 -> full frame', () => {
    const c = maxCenteredCrop(1, 1)
    expect(c.x).toBeCloseTo(0, 10)
    expect(c.y).toBeCloseTo(0, 10)
    expect(c.w).toBeCloseTo(1, 10)
    expect(c.h).toBeCloseTo(1, 10)
  })

  it('square image, ratio 16:9 (landscape) -> full width, shorter height, centered', () => {
    const c = maxCenteredCrop(16 / 9, 1)
    expect(c.w).toBeCloseTo(1, 10)
    expect(c.h).toBeCloseTo(9 / 16, 10)
    expect(c.x).toBeCloseTo(0, 10)
    expect(c.y).toBeCloseTo((1 - 9 / 16) / 2, 10)
    expectInBounds(c)
  })

  it('square image, tall ratio (2:3) -> full height, narrower width, centered', () => {
    const c = maxCenteredCrop(2 / 3, 1)
    expect(c.h).toBeCloseTo(1, 10)
    expect(c.w).toBeCloseTo(2 / 3, 10)
    expect(c.w).toBeLessThan(1)
    expect(c.x).toBeCloseTo((1 - 2 / 3) / 2, 10)
    expect(c.y).toBeCloseTo(0, 10)
    expectInBounds(c)
  })

  it('landscape image (imgAspect 1.5), ratio 1 -> square crop narrower than full width', () => {
    // normalized w/h = ratio/imgAspect = 1/1.5 = 0.6667 < 1 -> height limited
    const c = maxCenteredCrop(1, 1.5)
    expect(c.h).toBeCloseTo(1, 10)
    expect(c.w).toBeCloseTo(2 / 3, 10)
    expect(c.w).toBeLessThan(1)
    expect(c.x).toBeCloseTo((1 - 2 / 3) / 2, 10)
    expectInBounds(c)
  })

  it('result is always centered and in bounds', () => {
    for (const ratio of [1, 4 / 5, 5 / 4, 3 / 2, 2 / 3, 16 / 9]) {
      for (const imgAspect of [1, 1.5, 0.75, 2]) {
        const c = maxCenteredCrop(ratio, imgAspect)
        expectInBounds(c)
        // centered: equal margins
        expect(c.x).toBeCloseTo((1 - c.w) / 2, 9)
        expect(c.y).toBeCloseTo((1 - c.h) / 2, 9)
      }
    }
  })
})

describe('moveCrop', () => {
  it('moves the rect by the given delta', () => {
    const r = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 }
    const m = moveCrop(r, 0.1, -0.05)
    expect(m.x).toBeCloseTo(0.3, 10)
    expect(m.y).toBeCloseTo(0.15, 10)
    expect(m.w).toBeCloseTo(0.3, 10)
    expect(m.h).toBeCloseTo(0.3, 10)
  })

  it('clamps at the top-left edge', () => {
    const r = { x: 0.1, y: 0.1, w: 0.3, h: 0.3 }
    const m = moveCrop(r, -1, -1)
    expect(m.x).toBeCloseTo(0, 10)
    expect(m.y).toBeCloseTo(0, 10)
    expect(m.w).toBeCloseTo(0.3, 10)
    expect(m.h).toBeCloseTo(0.3, 10)
    expectInBounds(m)
  })

  it('clamps at the bottom-right edge without changing size', () => {
    const r = { x: 0.5, y: 0.5, w: 0.3, h: 0.4 }
    const m = moveCrop(r, 1, 1)
    expect(m.x).toBeCloseTo(0.7, 10)
    expect(m.y).toBeCloseTo(0.6, 10)
    expect(m.w).toBeCloseTo(0.3, 10)
    expect(m.h).toBeCloseTo(0.4, 10)
    expectInBounds(m)
  })
})

describe('resizeCrop free mode', () => {
  it("'se' grows w and h when dragging out", () => {
    const r = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 }
    const out = resizeCrop(r, 'se', 0.1, 0.2, null)
    expect(out.x).toBeCloseTo(0.2, 10)
    expect(out.y).toBeCloseTo(0.2, 10)
    expect(out.w).toBeCloseTo(0.4, 10)
    expect(out.h).toBeCloseTo(0.5, 10)
    expectInBounds(out)
  })

  it("'se' clamps at the far edge (w capped at 1)", () => {
    const r = { x: 0, y: 0, w: 0.5, h: 0.5 }
    const out = resizeCrop(r, 'se', 2, 2, null)
    expect(out.x).toBeCloseTo(0, 10)
    expect(out.y).toBeCloseTo(0, 10)
    expect(out.w).toBeCloseTo(1, 10)
    expect(out.h).toBeCloseTo(1, 10)
    expectInBounds(out)
  })

  it("'nw' anchors the bottom-right corner", () => {
    const r = { x: 0.4, y: 0.4, w: 0.3, h: 0.3 }
    // bottom-right corner is at (0.7, 0.7); drag top-left by (-0.1,-0.1)
    const out = resizeCrop(r, 'nw', -0.1, -0.1, null)
    expect(out.x).toBeCloseTo(0.3, 10)
    expect(out.y).toBeCloseTo(0.3, 10)
    expect(out.x + out.w).toBeCloseTo(0.7, 10)
    expect(out.y + out.h).toBeCloseTo(0.7, 10)
    expectInBounds(out)
  })

  it("'ne' anchors bottom-left, moves top and right edges", () => {
    const r = { x: 0.3, y: 0.3, w: 0.3, h: 0.3 }
    // anchor bottom-left (0.3, 0.6). Drag NE corner right/up.
    const out = resizeCrop(r, 'ne', 0.1, -0.1, null)
    expect(out.x).toBeCloseTo(0.3, 10)
    expect(out.x + out.w).toBeCloseTo(0.7, 10)
    expect(out.y).toBeCloseTo(0.2, 10)
    expect(out.y + out.h).toBeCloseTo(0.6, 10)
    expectInBounds(out)
  })

  it('never collapses to zero size even when dragged inward past the anchor', () => {
    const r = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 }
    const out = resizeCrop(r, 'se', -1, -1, null)
    expect(isFinitePositive(out.w)).toBe(true)
    expect(isFinitePositive(out.h)).toBe(true)
    expectInBounds(out)
  })
})

describe('resizeCrop with locked ratio (normRatio)', () => {
  it('preserves w/h ratio when growing', () => {
    const normRatio = 1.5 // w/h in normalized space
    const r = { x: 0.1, y: 0.1, w: 0.3, h: 0.2 }
    const out = resizeCrop(r, 'se', 0.15, 0, normRatio)
    expect(out.w / out.h).toBeCloseTo(normRatio, 6)
    expectInBounds(out)
  })

  it('preserves ratio even when clamping shrinks an axis', () => {
    const normRatio = 2 // wide
    const r = { x: 0, y: 0, w: 0.5, h: 0.25 }
    // drag se hard outwards; width would exceed bounds, so it must clamp and
    // keep the ratio
    const out = resizeCrop(r, 'se', 5, 5, normRatio)
    expect(out.w / out.h).toBeCloseTo(normRatio, 6)
    expectInBounds(out)
  })

  it('keeps ratio for an nw drag', () => {
    const normRatio = 0.75
    const r = { x: 0.3, y: 0.3, w: 0.3, h: 0.4 }
    const out = resizeCrop(r, 'nw', -0.1, 0, normRatio)
    expect(out.w / out.h).toBeCloseTo(normRatio, 6)
    expectInBounds(out)
  })
})
