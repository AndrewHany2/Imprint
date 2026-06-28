import { useEffect, useRef, useState } from 'react'
import { useImagesStore } from '@/store/useImagesStore'
import { useEditSliders } from '@/hooks/useEditSliders'
import { fullCrop, maxCenteredCrop, type CropRect } from '@/lib/crop'
import { PhotoViewer } from './PhotoViewer'
import { CropCanvas } from './CropCanvas'
import { CropPanel } from './CropPanel'
import { FilmstripBar } from './FilmstripBar'
import { SliderPanel, type GroupKey } from './SliderPanel'
import { EditPreferences } from './EditPreferences'

type RightTab = 'SLIDERS' | 'CROP' | 'MASKING'

export function EditView() {
  const images = useImagesStore((s) => s.images)
  const selectedId = useImagesStore((s) => s.selectedId)
  const image = images.find((i) => i.id === selectedId) ?? null
  const { adj, set, reset } = useEditSliders(selectedId)
  const [rightTab, setRightTab] = useState<RightTab>('SLIDERS')
  // Groups whose preview contribution is toggled off via the per-group eye.
  const [muted, setMuted] = useState<Set<GroupKey>>(new Set())
  const toggleMute = (key: GroupKey) =>
    setMuted((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  // --- Crop state, lifted so both the canvas and the cropped preview share it. ---
  const [crop, setCrop] = useState<CropRect>(fullCrop())
  const [straighten, setStraighten] = useState(0)
  const [aspect, setAspect] = useState<number | null>(null)
  const [imgAspect, setImgAspect] = useState<number | null>(null)
  // The preview src for the crop canvas (loaded the same way PhotoViewer does).
  const [src, setSrc] = useState<string | null>(null)

  // True while we're seeding crop/straighten from the loaded adjustment row, so
  // the persistence effect below doesn't echo that back to the DB.
  const loadingFromAdj = useRef(false)

  // Seed crop + straighten from the adjustment row whenever the image's adj
  // loads/changes. Guard against undefined fields (older rows / empty adj).
  useEffect(() => {
    if (!adj) return
    loadingFromAdj.current = true
    const cw = adj.crop_w ?? 1
    const ch = adj.crop_h ?? 1
    setCrop({
      x: adj.crop_x ?? 0,
      y: adj.crop_y ?? 0,
      w: cw > 0 ? cw : 1,
      h: ch > 0 ? ch : 1,
    })
    setStraighten(adj.straighten ?? 0)
    setAspect(null)
  }, [adj?.image_id])

  // Load the preview image for the crop canvas: thumbnail first, then hi-res.
  useEffect(() => {
    let active = true
    setSrc(null)
    setImgAspect(null)
    if (image?.thumbnail_path) {
      window.api
        .getThumbnail(image.thumbnail_path)
        .then((d) => active && d && setSrc((s) => s ?? d))
    }
    if (image?.file_path) {
      window.api.getPreview(image.file_path).then((d) => active && d && setSrc(d))
    }
    return () => {
      active = false
    }
  }, [image?.thumbnail_path, image?.file_path])

  // Persist crop + straighten changes, debounced so dragging doesn't spam the
  // DB. Skips the tick that seeded state from the adjustment row.
  useEffect(() => {
    if (loadingFromAdj.current) {
      loadingFromAdj.current = false
      return
    }
    if (selectedId == null) return
    // Don't persist until the loaded adjustment row matches the selected image —
    // otherwise an in-flight image switch could write the previous photo's crop.
    if (adj?.image_id !== selectedId) return
    const id = setTimeout(() => {
      window.api.saveCrop(selectedId, {
        crop_x: crop.x,
        crop_y: crop.y,
        crop_w: crop.w,
        crop_h: crop.h,
        straighten,
      })
    }, 250)
    return () => clearTimeout(id)
  }, [crop, straighten, selectedId])

  const onAspect = (ratio: number | null) => {
    setAspect(ratio)
    if (ratio != null && imgAspect != null) {
      setCrop(maxCenteredCrop(ratio, imgAspect))
    }
  }

  const onResetCrop = () => {
    setCrop(fullCrop())
    setStraighten(0)
    setAspect(null)
  }

  const isCrop = rightTab === 'CROP'

  return (
    <div className="flex h-full flex-1">
      {/* Center: photo + filmstrip */}
      <div className="flex flex-1 flex-col">
        {isCrop ? (
          <CropCanvas
            src={src}
            crop={crop}
            straighten={straighten}
            aspect={aspect}
            onChange={setCrop}
            onImageAspect={setImgAspect}
          />
        ) : (
          <PhotoViewer
            image={image}
            adj={adj}
            muted={muted}
            crop={crop}
            straighten={straighten}
          />
        )}
        <FilmstripBar />
      </div>

      {/* Right panel */}
      <div className="flex h-full w-[360px] flex-col border-l border-ink-700 bg-ink-800">
        <div className="flex border-b border-ink-700">
          {(['SLIDERS', 'CROP', 'MASKING'] as RightTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setRightTab(t)}
              className={`flex-1 py-2.5 text-xs font-semibold uppercase tracking-wide ${
                rightTab === t ? 'text-paper border-b-2 border-accent' : 'text-faint'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {rightTab === 'SLIDERS' ? (
            <>
              <EditPreferences />
              {adj && (
                <SliderPanel
                  adj={adj}
                  onChange={set}
                  onReset={reset}
                  muted={muted}
                  onToggleMute={toggleMute}
                />
              )}
            </>
          ) : rightTab === 'CROP' ? (
            <CropPanel
              straighten={straighten}
              aspect={aspect}
              onStraighten={setStraighten}
              onAspect={onAspect}
              onReset={onResetCrop}
            />
          ) : (
            <div className="flex h-40 items-center justify-center text-xs text-faint">
              {rightTab} — Coming Soon
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
