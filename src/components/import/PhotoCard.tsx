import { useEffect, useState, type KeyboardEvent } from 'react'
import { useImagesStore } from '@/store/useImagesStore'
import type { ImageRecord } from '@/types/image'

interface Props {
  image: ImageRecord
  index: number
  selected: boolean
  list?: boolean
  onClick: () => void
}

function useThumb(thumbnailPath: string | null) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (!thumbnailPath) {
      setSrc(null)
      return
    }
    window.api.getThumbnail(thumbnailPath).then((data) => {
      if (active) setSrc(data)
    })
    return () => {
      active = false
    }
  }, [thumbnailPath])
  return src
}

const activate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}

const stop = (fn: () => void) => (e: { stopPropagation: () => void }) => {
  e.stopPropagation()
  fn()
}

// Keep / reject / star controls — manual overrides over the AI cull.
function CullControls({ image }: Readonly<{ image: ImageRecord }>) {
  const refresh = useImagesStore((s) => s.refresh)
  const setCull = (value: number) => {
    window.api.setCull(image.id, image.culled === value ? 0 : value).then(refresh)
  }
  const setRating = (n: number) => {
    window.api.setRating(image.id, image.star_rating === n ? 0 : n).then(refresh)
  }
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={stop(() => setCull(1))}
        title="Keep"
        className={`mono h-5 w-5 rounded-[2px] text-xs ${
          image.culled === 1 ? 'bg-keep/20 text-keep' : 'text-faint hover:text-keep'
        }`}
      >
        ✓
      </button>
      <button
        onClick={stop(() => setCull(-1))}
        title="Reject"
        className={`mono h-5 w-5 rounded-[2px] text-xs ${
          image.culled === -1 ? 'bg-paper/10 text-paper/70' : 'text-faint hover:text-paper/70'
        }`}
      >
        ✕
      </button>
      <span className="ml-1 flex items-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={stop(() => setRating(n))}
            title={`${n} star${n > 1 ? 's' : ''}`}
            className={`text-[10px] leading-none ${
              n <= image.star_rating ? 'text-accent' : 'text-faint hover:text-muted'
            }`}
          >
            ★
          </button>
        ))}
      </span>
    </div>
  )
}

export function PhotoCard({ image, index, selected, list = false, onClick }: Readonly<Props>) {
  const src = useThumb(image.thumbnail_path)
  const rejected = image.culled === -1
  const kept = image.culled === 1

  if (list) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={activate(onClick)}
        aria-pressed={selected}
        className={`group flex cursor-pointer items-center gap-3 rounded-[3px] border px-2 py-1.5 text-left transition-colors ${
          selected ? 'border-accent bg-ink-700' : 'border-ink-700 hover:bg-ink-800'
        } ${rejected ? 'opacity-50' : ''}`}
      >
        <span className="mono w-8 shrink-0 text-[10px] text-accent/80">
          {String(index + 1).padStart(3, '0')}
        </span>
        <div className="relative h-9 w-14 shrink-0 overflow-hidden bg-ink-700 ring-1 ring-ink-600">
          {src ? (
            <img src={src} alt={image.filename} className="h-full w-full object-cover" />
          ) : (
            <div className="mono flex h-full w-full items-center justify-center text-[9px] text-faint">
              {image.file_type}
            </div>
          )}
        </div>
        <span className="mono flex-1 truncate text-xs text-paper/90">{image.filename}</span>
        {kept && <span className="text-keep">✓</span>}
        <CullControls image={image} />
      </div>
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={activate(onClick)}
      aria-pressed={selected}
      className={`group relative flex cursor-pointer flex-col text-left transition-transform hover:-translate-y-0.5 ${
        rejected ? 'opacity-40' : ''
      }`}
    >
      {/* Frame edge: mono frame number + filename, like a contact sheet */}
      <div className="flex items-baseline justify-between px-0.5 pb-1">
        <span className="mono text-[10px] text-accent/80">{String(index + 1).padStart(3, '0')}</span>
        <span className="mono truncate pl-2 text-[10px] text-faint">{image.filename}</span>
      </div>

      <div
        className={`relative aspect-[3/2] overflow-hidden bg-ink-700 ring-1 transition-all ${
          selected ? 'ring-2 ring-accent' : 'ring-ink-600 group-hover:ring-ink-500'
        }`}
      >
        {src ? (
          <img src={src} alt={image.filename} className="h-full w-full object-cover" />
        ) : (
          <div className="mono flex h-full w-full items-center justify-center text-[10px] text-faint">
            {image.file_type}
          </div>
        )}

        {/* Grease-pencil keep mark */}
        {kept && (
          <span className="cull-keep absolute right-1.5 top-1.5 text-lg font-bold leading-none text-accent drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
            ✓
          </span>
        )}
        {/* Reject strike */}
        {rejected && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="h-px w-2/3 rotate-[-8deg] bg-paper/50" />
          </span>
        )}

        {/* Manual cull controls — appear on hover */}
        <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
          <CullControls image={image} />
        </div>
      </div>
    </div>
  )
}
