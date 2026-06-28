import { useAppStore } from '@/store/useAppStore'
import { useImagesStore } from '@/store/useImagesStore'
import { useVisibleImages } from '@/hooks/useVisibleImages'
import { PhotoCard } from './PhotoCard'

export function PhotoGrid() {
  const visible = useVisibleImages()
  const gridView = useAppStore((s) => s.gridView)
  const selectedId = useImagesStore((s) => s.selectedId)
  const setSelected = useImagesStore((s) => s.setSelected)

  if (visible.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-faint">
        No frames match the current filters.
      </div>
    )
  }

  return (
    <div
      className={
        gridView
          ? 'grid grid-cols-3 gap-x-3 gap-y-4 p-5 xl:grid-cols-4'
          : 'flex flex-col gap-1.5 p-5'
      }
    >
      {visible.map((img, i) => (
        <PhotoCard
          key={img.id}
          image={img}
          index={i}
          list={!gridView}
          selected={img.id === selectedId}
          onClick={() => setSelected(img.id)}
        />
      ))}
    </div>
  )
}
