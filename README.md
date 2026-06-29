# Aftershoot Clone

A desktop Electron app that clones the core flow of [Aftershoot](https://aftershoot.com) — an AI-assisted photo culling and editing tool for photographers. Import RAW/JPEG photos, run simulated AI culling, build "Instant AI Profiles" through a guided wizard, tweak edit sliders, and export Lightroom-compatible `.xmp` sidecar files.

## Tech Stack

- **Electron** — desktop shell
- **React + TypeScript + Vite** — renderer UI
- **Tailwind CSS** — dark themed styling
- **better-sqlite3** — local DB (sessions, images, profiles, adjustments)
- **sharp** — thumbnail generation
- **exifr** — EXIF / embedded-preview reading
- **electron-store** — remembers the last opened session
- **Zustand** — renderer state

## Getting Started

```bash
npm install        # installs deps + rebuilds native modules for Electron
npm run dev        # starts Vite + Electron with hot reload
npm run build      # builds a distributable via electron-builder
npm run typecheck  # type-check renderer + electron
```

> **Note:** If your shell has `ELECTRON_RUN_AS_NODE=1` set, Electron launches as plain
> Node and the window won't open. Unset it (`unset ELECTRON_RUN_AS_NODE`) before running.

## Features

- **Import** — pick a folder, recursively scan for `.NEF/.CR2/.CR3/.ARW/.RAF/.JPG/.JPEG`,
  generate thumbnails, and display a responsive grid with a Get Started panel.
- **Cull** — mock AI scoring that selects ~40% of images as keepers.
- **Edit** — large viewer with live CSS-filter preview, bottom filmstrip, collapsible
  slider groups (White Balance, Light, Presence, HSL), and an Edit Preferences panel for
  choosing an AI Profile and applying it to all photos.
- **Instant AI Profile wizard** — base-style picker → upload `.xmp` preset → name profile →
  3 exposure + 3 temperature + 3 tint adjustment steps → animated "building" screen → done.
- **Export** — writes a Lightroom-compatible `.xmp` sidecar next to every image encoding the
  current slider values.

## Project Layout

```
electron/            Main process, preload bridge, IPC handlers, SQLite layer
src/components/      layout / import / cull / edit / profile / export / shared
src/store/           Zustand stores (app, images, profiles)
src/hooks/           useImageImport, useEditSliders
src/types/           shared TS types + window.api typings
```

The AI culling, profile "training", and reference wizard images are **simulated** — no real
ML model is bundled. RAW files that sharp can't decode fall back to their embedded EXIF
preview, then to a neutral placeholder thumbnail.
# Imprint
# Imprint
