// Pure multi-output ridge regression. No I/O, no domain knowledge.
// Solves, per output column, W = (XsᵀXs + λI)⁻¹ XsᵀY on standardized,
// bias-augmented features. The bias term is never regularized.

export interface RidgeModel {
  // weights[feature][output]; the final row (index nFeatures) is the bias.
  weights: number[][]
  featureMean: number[]
  featureStd: number[]
}

function standardizeColumns(X: number[][]): { mean: number[]; std: number[] } {
  const n = X.length
  const d = X[0]?.length ?? 0
  const mean = new Array(d).fill(0)
  const std = new Array(d).fill(0)
  for (const row of X) for (let j = 0; j < d; j++) mean[j] += row[j]
  for (let j = 0; j < d; j++) mean[j] /= n
  for (const row of X) for (let j = 0; j < d; j++) std[j] += (row[j] - mean[j]) ** 2
  for (let j = 0; j < d; j++) {
    std[j] = Math.sqrt(std[j] / n)
    if (std[j] < 1e-8) std[j] = 1 // guard constant features
  }
  return { mean, std }
}

// Augment a standardized row with a trailing bias term of 1.
function augment(row: number[], mean: number[], std: number[]): number[] {
  const out = new Array(row.length + 1)
  for (let j = 0; j < row.length; j++) out[j] = (row[j] - mean[j]) / std[j]
  out[row.length] = 1
  return out
}

// Invert a square matrix via Gauss-Jordan elimination with partial pivoting.
function invert(A: number[][]): number[][] {
  const n = A.length
  const M = A.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-12) continue // singular column; leave as-is
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    const pv = M[col][col]
    for (let j = 0; j < 2 * n; j++) M[col][j] /= pv
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col]
      for (let j = 0; j < 2 * n; j++) M[r][j] -= factor * M[col][j]
    }
  }
  return M.map((row) => row.slice(n))
}

export function trainRidge(X: number[][], Y: number[][], lambda = 1.0): RidgeModel {
  if (X.length === 0 || (X[0]?.length ?? 0) === 0) {
    throw new Error('trainRidge: empty training matrix')
  }
  const n = X.length
  const nFeat = X[0].length
  const nOut = Y[0].length
  const { mean, std } = standardizeColumns(X)
  const Xa = X.map((row) => augment(row, mean, std)) // n x (nFeat+1)
  const dim = nFeat + 1

  // A = XaᵀXa + λI (do not penalize the bias diagonal at index nFeat)
  const A: number[][] = Array.from({ length: dim }, () => new Array(dim).fill(0))
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j < dim; j++) {
      let s = 0
      for (let k = 0; k < n; k++) s += Xa[k][i] * Xa[k][j]
      A[i][j] = s
    }
    if (i < nFeat) A[i][i] += lambda
  }

  // B = XaᵀY  → dim x nOut
  const B: number[][] = Array.from({ length: dim }, () => new Array(nOut).fill(0))
  for (let i = 0; i < dim; i++)
    for (let o = 0; o < nOut; o++) {
      let s = 0
      for (let k = 0; k < n; k++) s += Xa[k][i] * Y[k][o]
      B[i][o] = s
    }

  const Ainv = invert(A)
  // weights = Ainv * B → dim x nOut
  const weights: number[][] = Array.from({ length: dim }, () => new Array(nOut).fill(0))
  for (let i = 0; i < dim; i++)
    for (let o = 0; o < nOut; o++) {
      let s = 0
      for (let k = 0; k < dim; k++) s += Ainv[i][k] * B[k][o]
      weights[i][o] = s
    }

  return { weights, featureMean: mean, featureStd: std }
}

export function predict(model: RidgeModel, x: number[]): number[] {
  const xa = augment(x, model.featureMean, model.featureStd)
  const nOut = model.weights[0].length
  const out = new Array(nOut).fill(0)
  for (let o = 0; o < nOut; o++) {
    let s = 0
    for (let i = 0; i < xa.length; i++) s += xa[i] * model.weights[i][o]
    out[o] = s
  }
  return out
}
