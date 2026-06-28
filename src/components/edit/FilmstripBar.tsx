import { useEffect, useState } from 'react'
import { useImagesStore } from '@/store/useImagesStore'
import type { ImageRecord } from '@/types/image'

function Thumb({
  image,
  index,
  selected,
  onClick,
}: {
  image: ImageRecord
  index: number
  selected: boolean
  onClick: () => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (image.thumbnail_path) {
      window.api.getThumbnail(image.thumbnail_path).then((d) => active && setSrc(d))
    }
    return () => {
      active = false
    }
  }, [image.thumbnail_path])

  return (
    <button
      onClick={onClick}
      className={`relative h-16 w-24 shrink-0 overflow-hidden rounded ring-2 ${
        selected ? 'ring-accent' : 'ring-transparent'
      }`}
    >
      <span className="mono absolute left-1 top-1 z-10 text-[8px] text-accent/80 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
        {String(index + 1).padStart(3, '0')}
      </span>
      {src ? (
        <img src={src} className="h-full w-full object-cover" alt={image.filename} />
      ) : (
        <div className="mono flex h-full w-full items-center justify-center bg-ink-700 text-[9px] text-faint">
          {image.file_type}
        </div>
      )}
    </button>
  )
}

export function FilmstripBar() {
  const images = useImagesStore((s) => s.images)
  const selectedId = useImagesStore((s) => s.selectedId)
  const setSelected = useImagesStore((s) => s.setSelected)

  return (
    <div className="flex h-[80px] items-center gap-2 overflow-x-auto border-t border-ink-700 bg-ink-900 px-3">
      {images.map((img, i) => (
        <Thumb
          key={img.id}
          image={img}
          index={i}
          selected={img.id === selectedId}
          onClick={() => setSelected(img.id)}
        />
      ))}
    </div>
  )
}
