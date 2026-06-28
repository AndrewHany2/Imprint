import { useMemo } from 'react'
import { useAppStore } from '@/store/useAppStore'
import { useImagesStore } from '@/store/useImagesStore'
import type { ImageRecord } from '@/types/image'

// Applies the active File Type / Orientation filters and sort order to the
// session's images. Shared by the import and cull grids.
export function useVisibleImages(): ImageRecord[] {
  const images = useImagesStore((s) => s.images)
  const fileType = useAppStore((s) => s.fileType)
  const orientation = useAppStore((s) => s.orientation)
  const sort = useAppStore((s) => s.sort)

  return useMemo(() => {
    let out = images
    if (fileType !== 'ALL') out = out.filter((i) => i.file_type === fileType)
    if (orientation !== 'ALL') out = out.filter((i) => i.orientation === orientation)

    const sorted = [...out]
    switch (sort) {
      case 'filename':
        sorted.sort((a, b) => a.filename.localeCompare(b.filename))
        break
      case 'newest':
        sorted.sort((a, b) => (b.captured_at ?? '').localeCompare(a.captured_at ?? ''))
        break
      case 'oldest':
        sorted.sort((a, b) => (a.captured_at ?? '').localeCompare(b.captured_at ?? ''))
        break
      case 'rating':
        sorted.sort((a, b) => b.star_rating - a.star_rating)
        break
    }
    return sorted
  }, [images, fileType, orientation, sort])
}
