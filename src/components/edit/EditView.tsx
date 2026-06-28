import { useState } from 'react'
import { useImagesStore } from '@/store/useImagesStore'
import { useEditSliders } from '@/hooks/useEditSliders'
import { PhotoViewer } from './PhotoViewer'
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

  return (
    <div className="flex h-full flex-1">
      {/* Center: photo + filmstrip */}
      <div className="flex flex-1 flex-col">
        <PhotoViewer image={image} adj={adj} muted={muted} />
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
