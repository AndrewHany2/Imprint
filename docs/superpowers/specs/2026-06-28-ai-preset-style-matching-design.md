# AI Style-Matching Presets — Design Spec

**Date:** 2026-06-28
**Status:** Draft for review
**Component:** Aftershoot-clone — AI profile / preset editing

## 1. Goal

Make the built-in "Aftershoot" base presets (True to Color, Light and Airy, Editorial, Mastin's Fuji 400, Bold and Colorful) produce **real, content-aware edits**. Each preset is anchored by **bundled example photographs** that embody its look. The app measures those examples to derive a **target style profile**, then for every imported photo it measures that photo and computes the develop settings needed to move that *specific* photo toward the target. A dark frame receives more exposure than a bright one; both converge on the same look. This is the "AI" — deterministic, local, offline, content-aware.

This supersedes the current behavior where the chosen base preset only changes a label/gradient and a small fixed recipe.

## 2. Decisions (locked during brainstorming)

- **AI role:** auto-edit each photo to match the look (not merely score/verify).
- **Engine:** local image analysis via `sharp` stats. No Claude API, no network at edit time.
- **Examples define the target:** the measured stats of each preset's example images drive the matchable channels.
- **Example sourcing:** real, openly-licensed photos fetched online by a one-time setup step; folders are drop-in replaceable.
- **Process:** full brainstorming flow (this spec → review → plan → build).

## 3. Style vector

Computed from `sharp(buffer).stats()` on the existing 480px thumbnail (cheap, ~ms):

| Metric | Derivation | Meaning |
|---|---|---|
| `luminance` | `(0.299·Rmean + 0.587·Gmean + 0.114·Bmean) / 255` | overall brightness (0–1) |
| `contrast` | mean of per-channel `stdev` / 255 | tonal spread (0–1) |
| `saturation` | mean pairwise channel-mean difference / 255 | chroma proxy (0–1) |
| `warmth` | `(Rmean − Bmean) / 255` | white-balance warm/cool (−1..1) |
| `tint` | `(Gmean − (Rmean+Bmean)/2) / 255` | green/magenta bias (−1..1) |

A `measureStyle(filePath) → StyleVector` helper lives in a new `electron/style.ts`.

## 4. Preset definition

A preset = **example-derived color/tone target** + **authored stylistic character**.

- **Target (from examples):** `luminance, contrast, saturation, warmth, tint` — the average style vector of the images in `assets/presets/<key>/`.
- **Character (authored constants per preset):** `highlights, shadows, whites, blacks, texture, clarity, dehaze` — these are not simple global stats, so they remain hand-authored (reuse the recipe values already in `electron/presets.ts`). These give each preset its stylistic "feel" beyond color/tone.

Targets are **measured once and cached** (a `preset_targets` row keyed by preset name + a hash of the example files, stored in SQLite; recomputed only if the example files change). If a preset folder has no measurable images, fall back to an **authored target** baked into `presets.ts` so the app always works offline.

## 5. Matching engine

`edit:apply-profile` becomes **async**. For the active profile's `base_preset`:

1. Resolve the target style vector (cached measurement of examples, or authored fallback).
2. For each session image, `measureStyle(thumbnail)` → source vector.
3. Compute develop settings to close the gap:
   - `exposure (stops) = clamp(log2(targetLum / max(sourceLum, ε)), −2, 2)`
   - `contrast = clamp((targetContrast − sourceContrast) · 200, −100, 100)`
   - `saturation = clamp((targetSat − sourceSat) · 200, −100, 100)`; `vibrance` = 0.6·saturation
   - `temperature = clamp(5500 + (targetWarmth − sourceWarmth) · 6000, 2000, 12000)`
   - `tint = clamp((targetTint − sourceTint) · 200, −100, 100)`
   - tonal-character sliders (`highlights…dehaze`) = the preset's authored character values
4. Layer the wizard's averaged exposure/temperature/tint samples as user refinements (same mapping as current code: ±100 → ±2 stops / ±2000K / ±50 tint), then clamp.
5. Upsert the full slider set per image (the existing dynamic-column upsert already added in `edit.ts`).

Scaling constants (the `·200`, `·6000`, etc.) are tunable and documented in code. Per-image `sharp.stats()` over a session (hundreds of thumbnails) completes in a few seconds; acceptable for a one-shot "Edit All Photos".

## 6. Example images — sourcing

A one-time, idempotent setup script (`npm run fetch-examples`, `scripts/fetch-preset-examples.mjs`):

- Downloads a small curated set (2–3 per preset) of **openly-licensed** photos (Wikimedia Commons / Openverse direct URLs; CC0/CC-BY) into `assets/presets/<key>/`, with a sibling `CREDITS.md` recording source + license.
- The curated URL list lives in the script; failures are non-fatal (logged, skipped).
- If, after fetching, a preset has zero local examples (offline / all failed), the app uses the authored fallback target for that preset.
- Folders are **drop-in**: replacing/adding photos and re-running the app recomputes that preset's target (file-hash cache invalidation).

The wizard's base-style step renders the actual example thumbnails (replacing the flat gradient preview), so the user sees each preset's look.

## 7. Data flow

```
setup: scripts/fetch-preset-examples → assets/presets/<key>/*.jpg
first apply for a preset:
  measureStyle(each example) → average → target  (cache: preset_targets keyed by name+filehash)
Edit All Photos:
  for each image: measureStyle(thumbnail) → deltas vs target
    → develop settings + authored character + user refinements → edit_adjustments (full slider set)
  renderer: bumpVersion → open editor + grid reflect new values; Export writes them to XMP
```

## 8. Files touched

- **New** `electron/style.ts` — `measureStyle`, `StyleVector`, gap→settings math.
- **New** `scripts/fetch-preset-examples.mjs` + `package.json` script.
- **New** `assets/presets/<key>/` (fetched at setup, git-ignored or committed per preference).
- `electron/presets.ts` — add authored fallback **targets** (style vectors) alongside existing character recipes.
- `electron/db.ts` — `preset_targets` cache table + migration.
- `electron/ipc/edit.ts` — async `apply-profile` using the engine.
- `electron/ipc/profiles.ts` / preload / `global.d.ts` — (optional) expose `getPresetExamples(key)` so the wizard can show thumbnails.
- `src/components/profile/InstantProfileWizard.tsx` — show real example thumbnails in the base-style step.

## 9. Error handling

- No examples / offline → authored fallback target; app fully functional.
- `sharp.stats()` failure on a corrupt thumbnail → skip that image's color match, apply character + refinements only (logged).
- Download failures → skipped with a logged warning; never block startup.

## 10. Out of scope (YAGNI)

- Claude / any network call at edit time.
- Real RAW pixel re-rendering (still develop-settings + CSS-filter preview + XMP export).
- Per-region/masking AI, subject detection, HSL targeting (only global tone/color matched; HSL stays user-driven).
- The Edit-tab "Presets" dropdown wiring (separate surface; not part of this work).

## 11. Testing / verification

- Unit: `measureStyle` on synthetic solid/gradient buffers returns expected luminance/warmth ordering; gap→settings math monotonic and clamped.
- Integration (real Electron): import a folder, apply each preset, confirm (a) distinct looks per preset, (b) a dark vs bright photo get different exposure but converge, (c) values persist and export to XMP.
- Build gates: `npm run typecheck` (both tsconfigs) + `vite build` green.

## 12. Open risk

Auto-sourced photos may not perfectly embody each named style, so measured targets could be milder/less distinct than ideal. Mitigations: authored fallback targets guarantee distinctness; folders are drop-in for real curated photos; character sliders preserve per-preset feel regardless of example quality.
