# Learned Profile — Per-Image Slider Prediction (Ridge Regression)

**Date:** 2026-06-28
**Status:** Design — awaiting review
**Topic:** Make "Instant AI Profile" actually learn the photographer's look from their
own example edits and apply it adaptively across every photo.

---

## 1. Problem

Today "Edit All Photos" writes **identical** slider values to every image in a session
(see `electron/ipc/edit.ts` `edit:apply-profile`). It never looks at the pixels, so a
bright outdoor frame and a dark indoor frame receive the same exposure/temperature/tint.
The result does not match a consistent *look* — it just copies numbers.

We want the workflow the user described:

1. The user edits a handful of **example photos** to define the desired look.
2. They hit **Apply to all photos**.
3. The system **learns from those examples** and applies the look to every remaining
   photo, **adapting per photo** so each one lands on the intended look despite a
   different base exposure / white balance.

The per-photo adaptation is the entire point — it is what makes this machine learning
rather than a blind copy, and it is what solves the "different base exposure" problem.

## 2. Approach (decisions locked during brainstorming)

| Decision | Choice |
|---|---|
| Source of the look | Learned from the **user's own edits** (not a pretrained/generic model) |
| Model output | **Predict the develop slider values** (parametric) — fits the existing pipeline |
| Model input | **Extracted image features** (shallow), not raw pixels |
| Algorithm | **Ridge (L2-regularized linear) regression**, self-trained, pure JS |
| Training scope | **Per-profile** — examples are `edit_adjustments` rows for that profile |
| Trigger | On demand at **Apply to all photos**, with a **low example threshold** + fallback |
| Threshold (N) | **5** example edits (default, single constant) |
| Runtime | In Electron **main process** — no ONNX, no Python, no model download, no GPU |

Ridge was chosen over k-NN / MLP because it trains in microseconds with a closed-form
solve, is stable with small N via regularization, and **extrapolates**: if the user
consistently pulls bright frames down and dark frames up, it learns a negative weight on
the brightness feature → exposure slider and applies it correctly even to photos
brighter/darker than any example.

## 3. Architecture & module layout

All new code under `electron/ai/`. Three focused, independently-testable units:

- **`features.ts`** — `extractFeatures(imagePath): Promise<number[]>`. Reads the cached
  480px thumbnail via `sharp` (`.raw()` + `.stats()`), returns a fixed-length, ordered
  feature vector. Single source of truth for feature **order**, used identically at train
  and predict time. Knows nothing about regression.
- **`ridge.ts`** — pure-JS ridge regression. `trainRidge(X, Y, lambda)` → `{ weights,
  featureMean, featureStd }`; `predict(model, x)` → `number[]`. Multi-output (one column
  per slider). Closed-form `W = (XᵀX + λI)⁻¹ XᵀY` on standardized features. Generic math,
  knows nothing about photos. ~15×15 solver, no dependencies.
- **`profileModel.ts`** — the only place the two meet. Gathers a profile's training rows,
  builds X/Y, trains, predicts for a set of images, clamps to slider ranges, returns
  predicted adjustment rows.

Changed files:

- **`electron/ipc/edit.ts`** — `edit:apply-profile` gains a branch: learned path if
  `≥ N` user examples, else the existing recipe path unchanged. Handler becomes async and
  streams progress.
- **`electron/db.ts`** — one migration: add `source TEXT DEFAULT 'user'` to
  `edit_adjustments`.
- **`electron/ipc/images.ts`** — its background-queue + `*-ready` event pattern is reused
  for session-wide feature extraction (a session may be hundreds of images).
- **`src/types/global.d.ts`** + renderer — `applyProfile` result gains
  `{ mode: 'learned' | 'recipe', trainedFrom: number }`; `EditPreferences.tsx` surfaces it.

## 4. Data flow & training-set definition

**What counts as a training example.** Manual edits and machine-applied rows are currently
indistinguishable in `edit_adjustments`. Add `source TEXT DEFAULT 'user'`:

- `edit:save-adjustments` (manual slider drags via `useEditSliders`) → `source='user'`.
- `edit:apply-profile` / `edit:apply-preset` recipe writes → `source='recipe'`.
- Learned predictions → `source='learned'`.

**Training set for a profile** = `edit_adjustments` rows where `profile_id = ?` AND
`source = 'user'`. Only deliberately hand-tuned photos teach the model.

**Apply-to-all flow (revised handler):**

1. Count training rows for the profile.
   - `< N` → existing recipe path; return `{ applied, mode:'recipe', trainedFrom:n }`.
2. For each training image: `extractFeatures(path)` → X row; its 13 slider values → Y row.
3. `trainRidge(X, Y, λ)` (standardized features, **λ = 1.0** default).
4. Compute HSL targets = **mean** of the training rows' HSL values (look-constant; see §5).
5. For every image in the session: extract features → predict 13 sliders → clamp to each
   slider's range → combine with HSL means → upsert with `source='learned'`.
6. Return `{ applied, mode:'learned', trainedFrom:n }`.

Step 5 touches every session image, so extraction streams progress events (reusing the
`images.ts` queue pattern); the handler is async.

## 5. Feature vector (fixed order, ~16 dims)

From the cached 480px thumbnail:

- Per-channel **mean** + **stdev** (R, G, B) → 6 (`sharp().stats()`).
- **Luma mean** & **median** (Rec.709 weights) → 2.
- **Shadow-clip fraction** (luma < 16/255), **highlight-clip fraction** (luma > 240/255)
  → 2 (from a 128px `.raw()` buffer).
- **R/G** and **B/G** channel ratios (as-shot WB proxy) → 2.
- **Colorfulness** (Hasler–Süsstrunk) → 1.
- **Contrast** (luma p95 − p5) → 1.
- EXIF **ISO** and **exposure-comp** if present (else 0) + a **present** flag → ~2.

Features standardized using train-set mean/std (stored in the model).

**Targets.** The **13 develop sliders** are predicted per image. **HSL (24 values)** are set
to the profile's training **mean** (look-constant, avoids overfitting on small N). This is a
deliberate first-build scope cut; per-image HSL prediction is a later upgrade.

## 6. Error handling

- **Undecodable image** at predict time → fall back to that image's recipe values; never
  crash the batch.
- **Singular / degenerate training matrix** (e.g. all-identical features) → λ keeps the
  solve stable; if still singular, fall back to the recipe path for the whole batch and
  report `mode:'recipe'`.
- **Missing EXIF** → zeros + present-flag (already handled by the feature extractor).
- **Below threshold** → recipe path (the designed fallback, not an error).

## 7. Testing

- `ridge.ts` — synthetic linear data with known weights; assert recovery within tolerance;
  assert regularization stabilizes a singular matrix.
- `features.ts` — committed fixture JPEG → assert deterministic vector + fixed length/order.
- `profileModel.ts` — tiny in-memory SQLite seeded with example edits; assert learned mode
  triggers at N, predictions are clamped in range, and `< N` takes the recipe path.
- Match the existing test runner (confirm vitest/jest setup when writing the plan).

## 8. Out of scope (first build)

- Per-image HSL prediction (uses profile mean for now).
- Background/continuous retraining (train on demand only).
- Pretrained-net cold start and heuristic auto-normalization (separate, optional follow-ons).
- Model persistence/caching (retrain on demand; cheap enough).

## 9. Open items for the implementation plan

- Confirm the test runner and add the fixture image.
- Confirm exact slider min/max ranges for clamping from `src/types/edit.ts`.
- Decide progress-event shape (reuse `images:metadata-ready` style).

## 10. As-built notes (post-implementation)

Differences between this design and the shipped implementation, recorded after a
gap audit:

- **Concurrency model (§3/§4).** Session-wide feature extraction is NOT a detached
  `images.ts`-style background queue. The `edit:apply-profile` handler stays an
  awaited async IPC call (so the renderer gets the `{ mode, applied, … }` result
  to drive its status text), but extraction now runs through a bounded-concurrency
  worker pool (`mapWithConcurrency`, ~`min(cpus,8)` in flight) plus an in-run
  feature cache, instead of the original serial `for await` loop. This delivered
  the required speed-up without the detached-queue rearchitecture.
- **Decode cost.** `extractFeatures` decodes each image exactly once (a single
  128px raw pass feeds both per-channel stats and the per-pixel features); the
  earlier full-res `sharp().stats()` pass was removed.
- **Predict-time source.** Only cached thumbnails are fed to sharp. Images with no
  thumbnail (and undecodable / non-finite-feature frames) take the recipe fallback
  — multi-MP RAW originals are never decoded in the apply loop.
- **Feature vector (§5).** 17 features, not ~16: the EXIF `exif_present` flag was
  added so a genuine ISO-100 / 0-EV frame is distinguishable from one with no EXIF.
- **Undecodable fallback (§6).** A fallback frame still receives the profile's mean
  HSL "look" (`{ ...recipeSettings, ...hslMean }`), so one bad frame no longer
  drops the constant color look.
- **Logic location / testing.** All branching/training/prediction logic lives in a
  pure, dependency-injected core (`electron/ai/applyProfile.ts` →
  `planProfileApply`), unit-tested with in-memory fakes. DB-backed migration/handler
  tests remain out of scope: `better-sqlite3` is compiled for Electron's ABI and
  will not load under the node-based vitest runner.
- **In-run caching (§8).** Per-apply feature caching was added (a training image
  reused in the session is decoded once). Cross-apply persistence remains out of
  scope.
