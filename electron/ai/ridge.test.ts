import { describe, it, expect } from 'vitest'
import { trainRidge, predict } from './ridge'

describe('ridge regression', () => {
  it('recovers a known linear relationship (single output)', () => {
    // y = 2*f0 - 3*f1 + 5
    const X = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ]
    const Y = X.map(([a, b]) => [2 * a - 3 * b + 5])
    const model = trainRidge(X, Y, 0.0001)
    expect(predict(model, [3, 1])[0]).toBeCloseTo(2 * 3 - 3 * 1 + 5, 1)
    expect(predict(model, [-1, 4])[0]).toBeCloseTo(2 * -1 - 3 * 4 + 5, 1)
  })

  it('handles multiple outputs at once', () => {
    const X = [[0], [1], [2], [3]]
    const Y = X.map(([a]) => [a + 1, -2 * a]) // out0 = a+1, out1 = -2a
    const model = trainRidge(X, Y, 0.0001)
    const p = predict(model, [5])
    expect(p[0]).toBeCloseTo(6, 1)
    expect(p[1]).toBeCloseTo(-10, 1)
  })

  it('stays finite on a degenerate (constant) feature via regularization', () => {
    const X = [[1, 0.5], [1, 0.5], [1, 0.5], [1, 0.5]] // feature 0 is constant
    const Y = [[10], [10], [11], [9]]
    const model = trainRidge(X, Y, 1.0)
    const out = predict(model, [1, 0.5])[0]
    expect(Number.isFinite(out)).toBe(true)
    expect(out).toBeGreaterThan(5)
    expect(out).toBeLessThan(15)
  })

  it('throws a descriptive error on an empty training matrix', () => {
    expect(() => trainRidge([], [])).toThrow('trainRidge: empty training matrix')
  })
})
