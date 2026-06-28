import { create } from 'zustand'

export type Tab = 'IMPORT' | 'CULL' | 'EDIT' | 'RETOUCH'
export type FileTypeFilter = 'ALL' | 'RAW' | 'JPEG'
export type OrientationFilter = 'ALL' | 'Landscape' | 'Portrait'
export type SortKey = 'filename' | 'newest' | 'oldest' | 'rating'

export const SORT_LABELS: Record<SortKey, string> = {
  filename: 'Filename',
  newest: 'Newest first',
  oldest: 'Oldest first',
  rating: 'Rating',
}
const SORT_ORDER: SortKey[] = ['filename', 'newest', 'oldest', 'rating']

interface AppState {
  tab: Tab
  setTab: (tab: Tab) => void
  gridView: boolean
  setGridView: (v: boolean) => void
  // Import filtering / sorting
  filtersVisible: boolean
  toggleFilters: () => void
  fileType: FileTypeFilter
  setFileType: (v: FileTypeFilter) => void
  orientation: OrientationFilter
  setOrientation: (v: OrientationFilter) => void
  sort: SortKey
  setSort: (v: SortKey) => void
  cycleSort: () => void
}

export const useAppStore = create<AppState>((set) => ({
  tab: 'IMPORT',
  setTab: (tab) => set({ tab }),
  gridView: true,
  setGridView: (gridView) => set({ gridView }),
  filtersVisible: true,
  toggleFilters: () => set((s) => ({ filtersVisible: !s.filtersVisible })),
  fileType: 'ALL',
  setFileType: (fileType) => set({ fileType }),
  orientation: 'ALL',
  setOrientation: (orientation) => set({ orientation }),
  sort: 'filename',
  setSort: (sort) => set({ sort }),
  cycleSort: () =>
    set((s) => ({ sort: SORT_ORDER[(SORT_ORDER.indexOf(s.sort) + 1) % SORT_ORDER.length] })),
}))
