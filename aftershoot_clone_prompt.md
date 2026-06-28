# Claude Code Prompt: Aftershoot Clone (Electron App)

## Reference Screenshots

> These screenshots from Aftershoot show the exact UI, flow, and features to replicate.

### Screen 1 — Import Tab: Photo Grid (937 RAW files)
![Import Tab - Photo Grid](img1.png)

### Screen 2 — Get Started Panel: Culling / Editing / Retouching
![Get Started Panel](img2.png)

### Screen 3 — Edit Preferences: AI Profile Selected (My Style 3)
![Edit Preferences - AI Profile](img3.png)

### Screen 4 — Start Editing Modal: Professional vs Instant AI Profile + Base Style Picker
![Start Editing Modal](img4.png)

### Screen 5 — Upload Lightroom Preset + Name Profile + Exposure Adjustment Step 1
![Upload Preset and Name Profile](img5.png)

### Screen 6 — Exposure Adjustments Step 1 & 2 (Outdoor Portrait / Indoor Portrait)
![Exposure Adjustments](img6.png)

### Screen 7 — Exposure Step 3 + Temperature Adjustments Step 1
![Exposure Step 3 and Temperature](img7.png)

### Screen 8 — Tint Adjustments Step 1 & 3 + Generate Profile Button
![Tint Adjustments](img8.png)

### Screen 9 — Building Instant AI Profile (Rainbow Border Loading) + Profile Complete
![Building Profile](img9.png)

### Screen 10 — Edit Tab: AI Profile Panel with Instant Profiles List
![Edit Tab - AI Profiles](img10.png)

### Screen 11 — Edit View: Full Sliders Panel (White Balance, Light, Presence, HSL)
![Edit View - Sliders](img11.png)

### Screen 12 — Export: XMP Sidecar Files Generated Per Image
![Export XMP Sidecars](img12.png)

---

## Project Overview

Build a desktop Electron application that clones the core functionality of **Aftershoot** — an AI-powered photo culling and editing tool for photographers. The app should support importing RAW/JPEG photos, AI-assisted culling, applying edit profiles with sliders, and exporting XMP sidecar files.

---

## Tech Stack

- **Electron** (latest) — desktop shell
- **React + TypeScript** — renderer UI
- **Vite** — bundler for renderer
- **Tailwind CSS** — styling (dark theme, similar to Aftershoot's dark UI)
- **better-sqlite3** — local database for sessions, profiles, image metadata
- **sharp** — image processing and thumbnail generation
- **exifr** — reading EXIF/metadata from RAW and JPEG files
- **electron-store** — persistent app settings

---

## Project Structure

```
aftershoot-clone/
├── electron/
│   ├── main.ts              # Main process
│   ├── preload.ts           # Preload bridge (contextBridge)
│   └── ipc/
│       ├── images.ts        # IPC: import, scan, metadata
│       ├── profiles.ts      # IPC: AI profile CRUD
│       ├── export.ts        # IPC: export XMP sidecars
│       └── culling.ts       # IPC: culling logic
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── components/
│   │   ├── layout/
│   │   │   ├── TopNav.tsx           # IMPORT | CULL | EDIT | RETOUCH tabs
│   │   │   └── Sidebar.tsx          # Right panel (Get Started / Edit Preferences)
│   │   ├── import/
│   │   │   ├── ImportView.tsx       # Grid of imported photos
│   │   │   ├── PhotoGrid.tsx        # Thumbnail grid
│   │   │   └── PhotoCard.tsx        # Individual photo card with filename
│   │   ├── cull/
│   │   │   └── CullView.tsx         # AI culling view
│   │   ├── edit/
│   │   │   ├── EditView.tsx         # Edit tab with photo + sliders
│   │   │   ├── SliderPanel.tsx      # All slider groups
│   │   │   ├── SliderGroup.tsx      # Collapsible group (Light, Presence, etc.)
│   │   │   ├── SliderRow.tsx        # Single labeled slider
│   │   │   └── FilmstripBar.tsx     # Bottom thumbnail strip
│   │   ├── profile/
│   │   │   ├── GetStartedPanel.tsx       # Right panel: Culling / Editing / Retouching
│   │   │   ├── CreateProfileModal.tsx    # Professional vs Instant AI Profile dialog
│   │   │   ├── InstantProfileWizard.tsx  # Multi-step wizard
│   │   │   ├── ExposureStep.tsx          # Exposure adjustment step (3 images)
│   │   │   ├── TemperatureStep.tsx       # Temperature adjustment step
│   │   │   ├── TintStep.tsx              # Tint adjustment step
│   │   │   └── ProfileComplete.tsx       # Profile built confirmation
│   │   └── shared/
│   │       ├── Slider.tsx
│   │       ├── Modal.tsx
│   │       └── Button.tsx
│   ├── store/
│   │   ├── useAppStore.ts       # Zustand global store
│   │   ├── useImagesStore.ts    # Images list, selected, metadata
│   │   └── useProfileStore.ts   # AI profiles list, active profile
│   ├── hooks/
│   │   ├── useImageImport.ts
│   │   └── useEditSliders.ts
│   └── types/
│       ├── image.ts
│       ├── profile.ts
│       └── edit.ts
├── package.json
├── electron-builder.yml
├── vite.config.ts
└── tsconfig.json
```

---

## Core Features to Implement

### 1. Top Navigation Bar
Four tab buttons centered at top: **IMPORT | CULL | EDIT | RETOUCH**  
Active tab highlighted. Trial warning banner at very top (red bar).  
Left side: grid/list view toggle, filter icon, sort icon, "Add More Images" button.  
Right side: "Create Gallery" + "Export" buttons (visible in EDIT tab).

---

### 2. IMPORT Tab — Photo Grid

**Behavior:**
- User clicks "Add More Images" → opens native folder picker dialog (via `dialog.showOpenDialog`)
- Scan selected folder recursively for `.NEF`, `.CR2`, `.CR3`, `.ARW`, `.RAF`, `.JPG`, `.JPEG` files
- Show "Updating metadata..." loading state while scanning
- Display photos in a **3-column responsive grid**
- Each card shows: thumbnail (generated via sharp), filename (e.g. `DSC_6230.NEF`)
- Bottom status bar: `raw (937)  👁 1/937`
- Filter bar at top: **File Type** | **Orientation** | **Capture Info** dropdowns

**Right Panel (Get Started):**
Three cards stacked vertically:
```
⭐ Culling
   The AI will analyze and select the best images while separating the rest for easier review.

≡  Editing  
   Use a Professional AI Profile or AI Style to take care of the bulk of your editing needs.

✏️ Retouching
   Add the finishing touches to your photos without leaving the app.
```

---

### 3. EDIT Tab — Edit Preferences Panel

**Right panel — Edit Preferences:**

```
AI Profile
[ Choose AI Profile ▼ ]

  [ Ignore AI Profiles... ]
  [ Crop & Straighten only ]
  
  INSTANT PROFILES
  🟣 party      RAW  WB Updated
  🟣 awesome01  RAW  WB Updated  
  🟡 أندرو      RAW  WB Updated

Color Profile
[ Select Color Profile ▼ ]

AI Cropping    [toggle]
AI Straightening [toggle]
AI Masking     [toggle]

[ Edit All Photos ]
```

When an AI Profile is selected, show its name + "Customize Profile" button + selected color profile.

**Left area — Photo Viewer:**
- Large single photo display
- Bottom filmstrip of all imported photos (horizontal scroll)
- Tabs at top of right panel: **SLIDERS | CROP | MASKING**

**SLIDERS panel sections (all collapsible):**
```
▼ Histogram          [Coming Soon]
▼ Presets            [ Select Preset ▼ ]
▼ Color Profile      [ wedding sunny,01 ▼ ]  [eye] [reset]

▼ White Balance                              [eye] [reset]
   White Balance      [ Custom ▼ ]
   Temperature        ─────●──────────       3395
   Tint               ──────────●────         -46

▼ Light                                      [eye] [reset]
   Exposure           ──────────●────        +0.60
   Contrast           ──────────●────         +3
   Highlights         ─────●──────────        -9
   Shadows            ──────────●────         -1
   Whites             ─────●──────────        -8
   Blacks             ──────────●────         -1

▼ Presence                                   [eye] [reset]
   Texture            ──────────●────
   Clarity            ──────────●────
   Dehaze             ──────────●────        +28
   Vibrance           ──────────●────
   Saturation         ──────────●────         -1

▼ Curves             [Coming Soon]
▼ HSL                                        [eye] [reset]
   Tabs: HUE | SATURATION | LUMINANCE | ALL
```

---

### 4. Instant AI Profile Creation Wizard

**Step 1 — Trigger:**  
In IMPORT tab right panel, click "Editing" card → opens **Start Editing** modal with two options:

```
┌─────────────────────────┬─────────────────────────┐
│  PROFESSIONAL AI PROFILE│    INSTANT AI PROFILE   │
│  [Recommended]          │                         │
│                         │  [grid of sample imgs]  │
│  [grid of sample imgs]  │   Portus 4800 AI Profile│
│  One Consistent Style   │                         │
│                         │                         │
│  Professional AI profile│  Instant AI Profile     │
│  Upload at least 2,500  │  Upload your favorite   │
│  of your own edited     │  Lightroom preset to    │
│  images from Lightroom  │  create an AI Profile   │
│  or Capture One to train│  in just a couple of    │
│  an AI Profile that     │  minutes and edit your  │
│  mirrors your editing   │  images in the same     │
│  style.                 │  style.                 │
│                         │                         │
│  [Create]               │  [Create]               │
└─────────────────────────┴─────────────────────────┘
```

User selects **Instant AI Profile → Create**.

---

**Step 2 — No Lightroom Preset? Dialog:**
```
No Lightroom Preset?
Choose a style and we'll provide a base preset to build an Instant Profile

[ True to Color ] [ Light and Airy ] [ Editorial ] [ Mastin's Fuji 400 ] [ Bold and Colorful ]

[Large preview image]
Preview: True to Color

[Use Lightroom Preset]                              [Next]
```

---

**Step 3 — Upload a Lightroom Preset:**
```
Upload a Lightroom Preset
Select one preset as the base of your Instant AI Profile.

[ upload icon / drag & drop area ]
[ Select from my presets ▼ ]
OR
Drag and Drop or browse files (.xmp)

[Use Aftershoot Preset]
```
- Accept `.xmp` files via file dialog
- Store uploaded preset name

---

**Step 4 — Name your Instant AI Profile:**
```
Name your Instant AI Profile

[ أندرو                    ]  ← text input
Based on Maley - 1

Profile Type:  ● RAW   ○ JPEG

[Back]                                    [Next]
```

---

**Step 5 — Exposure Adjustments (1 of 3):**
```
Exposure Adjustments (1 of 3)
Adjust the slider below to achieve the desired Exposure level for this image.

[Reference image: Outdoor Portrait - wedding couple]
                           ⚠️ This is not the final edit

[────────────●────────────────────────────]  ← slider

[Back]                                    [Next]
```
Repeat for images 2 (Indoor Portrait) and 3 (Outdoor Natural Light).

---

**Step 6 — Temperature Adjustments (1 of 3):**
Same layout, slider has blue→yellow gradient track. Repeat × 3.

---

**Step 7 — Tint Adjustments (1 of 3):**
Same layout, slider has green→magenta gradient track. Repeat × 3.  
Last image shows **[Generate Profile]** button instead of Next.

---

**Step 8 — Building Profile:**
```
╔══════════════════════════════════╗  ← rainbow animated border
║  Building your Instant AI Profile ║
║  This will only take a few seconds║
║  [████████░░░░░░░░░░░░░░░░]      ║
╚══════════════════════════════════╝
```
Simulate 2–4 second build with animated progress bar + rainbow glow border.

---

**Step 9 — Profile Complete:**
```
Profile Complete!
[TOP]              [Activate]

[  🅰  ]           ← large teal icon
  أندرو
  Based on Maley - 1

[Finish]  [Start Editing]
```

---

### 5. Export — XMP Sidecar Files

When user clicks **Export**:
- For each imported image file, generate a `.xmp` sidecar file alongside it
- XMP should encode the current slider values in standard Lightroom-compatible XMP format:

```xml
<?xpacket begin='' id='W5M0MpCehiHzreSzNTczkc9d'?>
<x:xmpmeta xmlns:x='adobe:ns:meta/'>
  <rdf:RDF xmlns:rdf='http://www.w3.org/1999/02/22-rdf-syntax-ns#'>
    <rdf:Description rdf:about=''
      xmlns:crs='http://ns.adobe.com/camera-raw-settings/1.0/'
      crs:Temperature='3395'
      crs:Tint='-46'
      crs:Exposure2012='+0.60'
      crs:Contrast2012='+3'
      crs:Highlights2012='-9'
      crs:Shadows2012='-1'
      crs:Whites2012='-8'
      crs:Blacks2012='-1'
      crs:Clarity2012='0'
      crs:Vibrance='0'
      crs:Saturation='-1'
    />
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end='w'?>
```

- Show export progress dialog
- After export, show file count summary

---

### 6. Database Schema (SQLite)

```sql
-- Sessions
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  folder_path TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Images
CREATE TABLE images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER REFERENCES sessions(id),
  file_path TEXT UNIQUE,
  filename TEXT,
  file_type TEXT,       -- 'RAW' or 'JPEG'
  orientation TEXT,
  width INTEGER,
  height INTEGER,
  captured_at DATETIME,
  thumbnail_path TEXT,
  culled INTEGER DEFAULT 0,   -- 0=unreviewed, 1=selected, -1=rejected
  star_rating INTEGER DEFAULT 0
);

-- AI Profiles
CREATE TABLE ai_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  type TEXT,            -- 'instant' or 'professional'
  preset_name TEXT,
  profile_type TEXT,    -- 'RAW' or 'JPEG'
  exposure_1 REAL DEFAULT 0,
  exposure_2 REAL DEFAULT 0,
  exposure_3 REAL DEFAULT 0,
  temperature_1 REAL DEFAULT 0,
  temperature_2 REAL DEFAULT 0,
  temperature_3 REAL DEFAULT 0,
  tint_1 REAL DEFAULT 0,
  tint_2 REAL DEFAULT 0,
  tint_3 REAL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Edit Adjustments (per image)
CREATE TABLE edit_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  image_id INTEGER REFERENCES images(id),
  profile_id INTEGER REFERENCES ai_profiles(id),
  temperature REAL DEFAULT 0,
  tint REAL DEFAULT 0,
  exposure REAL DEFAULT 0,
  contrast REAL DEFAULT 0,
  highlights REAL DEFAULT 0,
  shadows REAL DEFAULT 0,
  whites REAL DEFAULT 0,
  blacks REAL DEFAULT 0,
  texture REAL DEFAULT 0,
  clarity REAL DEFAULT 0,
  dehaze REAL DEFAULT 0,
  vibrance REAL DEFAULT 0,
  saturation REAL DEFAULT 0,
  exported INTEGER DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## UI Design Requirements

- **Theme:** Dark background `#1a1a1a` / `#222222`, panel backgrounds `#2a2a2a`
- **Accent:** Blue `#4A9EFF` for active states, buttons, sliders
- **Text:** White primary, `#888` secondary/labels
- **Top nav active tab:** White underline indicator
- **Cards in Get Started panel:** Slightly lighter background with icon + title + description
- **Photo grid:** Tight spacing, filenames in small gray text above each card
- **Sliders:** Custom styled range inputs with circular thumb
- **Wizard modals:** Centered, dark overlay, rounded corners `border-radius: 12px`
- **Rainbow glow:** CSS animation `@keyframes rainbow-border` for profile building step
- **Filmstrip:** Fixed height ~80px at bottom of edit view, horizontal scroll

---

## IPC Channels (Electron main ↔ renderer)

```
images:import-folder     → { folderPath }         → Image[]
images:get-all           → { sessionId }           → Image[]
images:get-thumbnail     → { imagePath }           → base64 string

profiles:create-instant  → { name, presets... }    → Profile
profiles:get-all         →                         → Profile[]
profiles:delete          → { id }                  → void

edit:get-adjustments     → { imageId }             → EditAdjustment
edit:save-adjustments    → { imageId, sliders }    → void
edit:apply-profile       → { sessionId, profileId }→ void

export:xmp               → { sessionId }           → { exported: number }

culling:run              → { sessionId }            → void
```

---

## Setup Instructions to Generate

Include a complete `package.json`, `vite.config.ts`, `tsconfig.json`, and `electron-builder.yml`. The app should run with:

```bash
npm install
npm run dev       # starts Electron + Vite dev server
npm run build     # builds distributable
```

---

## Notes

- Use **mock/simulated AI** for culling (random scoring) since no real AI model is needed — just simulate selection of ~40% best images
- Thumbnail generation should be async and non-blocking (use worker or IPC queue)
- The wizard reference images (for Exposure/Temperature/Tint steps) can be bundled sample photos in `assets/reference/`
- Profile "building" is a simulated delay (2–3 seconds) with animated progress
- The app should remember the last opened session on relaunch
