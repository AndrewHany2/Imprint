import { create } from 'zustand'
import type { ImageRecord } from '@/types/image'

interface ImagesState {
  sessionId: number | null
  images: ImageRecord[]
  selectedId: number | null
  loading: boolean
  // Bumped when per-image adjustments change underneath the active image
  // (e.g. after "Edit All Photos"), so open editors re-fetch their values.
  version: number
  setSession: (id: number) => void
  setImages: (images: ImageRecord[]) => void
  setSelected: (id: number | null) => void
  setLoading: (v: boolean) => void
  setThumbnail: (id: number, thumbnailPath: string) => void
  setMetadata: (id: number, meta: Partial<ImageRecord>) => void
  bumpVersion: () => void
  refresh: () => Promise<void>
}

export const useImagesStore = create<ImagesState>((set, get) => ({
  sessionId: null,
  images: [],
  selectedId: null,
  loading: false,
  version: 0,
  setSession: (sessionId) => set({ sessionId }),
  setImages: (images) =>
    set((s) => ({ images, selectedId: s.selectedId ?? images[0]?.id ?? null })),
  setSelected: (selectedId) => set({ selectedId }),
  setLoading: (loading) => set({ loading }),
  setThumbnail: (id, thumbnailPath) =>
    set((s) => ({
      images: s.images.map((img) =>
        img.id === id ? { ...img, thumbnail_path: thumbnailPath } : img
      ),
    })),
  setMetadata: (id, meta) =>
    set((s) => ({
      images: s.images.map((img) => (img.id === id ? { ...img, ...meta } : img)),
    })),
  bumpVersion: () => set((s) => ({ version: s.version + 1 })),
  refresh: async () => {
    const { sessionId } = get()
    if (sessionId == null) return
    const images = await window.api.getImages(sessionId)
    set((s) => ({ images, selectedId: s.selectedId ?? images[0]?.id ?? null }))
  },
}))
