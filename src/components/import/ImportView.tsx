import { useState } from 'react'
import { useAppStore, SORT_LABELS, type SortKey } from '@/store/useAppStore'
import { useImagesStore } from '@/store/useImagesStore'
import { useVisibleImages } from '@/hooks/useVisibleImages'
import { PhotoGrid } from './PhotoGrid'

interface DropdownProps {
  label: string
  value: string
  options: { value: string; label: string }[]
  onSelect: (value: string) => void
}

function FilterDropdown({ label, value, options, onSelect }: Readonly<DropdownProps>) {
  const [open, setOpen] = useState(false)
  const active = value !== 'ALL' && value !== options[0]?.value
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-[3px] border px-3 py-1.5 text-xs ${
          active
            ? 'border-accent/60 text-accent'
            : 'border-ink-600 text-muted hover:border-ink-500 hover:text-paper'
        }`}
      >
        {label} <span className="text-faint">▾</span>
      </button>
      {open && (
        <div className="absolute z-20 mt-1 min-w-[10rem] rounded-[3px] border border-ink-600 bg-ink-800 py-1 shadow-xl">
          {options.map((o) => (
            <button
              key={o.value}
              onClick={() => {
                onSelect(o.value)
                setOpen(false)
              }}
              className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-ink-700 ${
                o.value === value ? 'text-accent' : 'text-paper'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function FilterBar() {
  const fileType = useAppStore((s) => s.fileType)
  const setFileType = useAppStore((s) => s.setFileType)
  const orientation = useAppStore((s) => s.orientation)
  const setOrientation = useAppStore((s) => s.setOrientation)
  const sort = useAppStore((s) => s.sort)
  const setSort = useAppStore((s) => s.setSort)

  return (
    <div className="flex items-center gap-2 border-b border-ink-700 px-5 py-2.5">
      <span className="eyebrow mr-1">Filter</span>
      <FilterDropdown
        label="File Type"
        value={fileType}
        onSelect={(v) => setFileType(v as 'ALL' | 'RAW' | 'JPEG')}
        options={[
          { value: 'ALL', label: 'All types' },
          { value: 'RAW', label: 'RAW' },
          { value: 'JPEG', label: 'JPEG' },
        ]}
      />
      <FilterDropdown
        label="Orientation"
        value={orientation}
        onSelect={(v) => setOrientation(v as 'ALL' | 'Landscape' | 'Portrait')}
        options={[
          { value: 'ALL', label: 'Any orientation' },
          { value: 'Landscape', label: 'Landscape' },
          { value: 'Portrait', label: 'Portrait' },
        ]}
      />
      <FilterDropdown
        label="Sort"
        value={sort}
        onSelect={(v) => setSort(v as SortKey)}
        options={(Object.keys(SORT_LABELS) as SortKey[]).map((k) => ({
          value: k,
          label: SORT_LABELS[k],
        }))}
      />
    </div>
  )
}

export function ImportView() {
  const images = useImagesStore((s) => s.images)
  const selectedId = useImagesStore((s) => s.selectedId)
  const loading = useImagesStore((s) => s.loading)
  const filtersVisible = useAppStore((s) => s.filtersVisible)
  const visible = useVisibleImages()
  const rawCount = images.filter((i) => i.file_type === 'RAW').length
  const jpegCount = images.length - rawCount
  const viewedIndex = Math.max(0, visible.findIndex((i) => i.id === selectedId)) + 1

  return (
    <div className="view-in flex h-full flex-1 flex-col">
      {filtersVisible && <FilterBar />}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-ink-500 border-t-accent" />
            <span className="mono text-xs tracking-wide">Updating metadata…</span>
          </div>
        ) : images.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-faint">
            <div className="mb-4 text-6xl opacity-40">▦</div>
            <div className="eyebrow mb-1">Empty roll</div>
            <div className="text-sm text-muted">Add a folder to load your frames.</div>
          </div>
        ) : (
          <PhotoGrid />
        )}
      </div>

      {/* Bottom readout */}
      <div className="flex items-center gap-4 border-t border-ink-700 px-5 py-2 mono text-[11px] text-muted">
        <span className="text-accent">RAW</span>
        <span>{String(rawCount).padStart(3, '0')}</span>
        <span className="text-faint">·</span>
        <span className="text-paper/70">JPEG</span>
        <span>{String(jpegCount).padStart(3, '0')}</span>
        <span className="ml-auto flex items-center gap-3">
          {images.length > 0 && (
            <span className="text-faint">
              ◉ {String(viewedIndex).padStart(3, '0')}/{String(visible.length).padStart(3, '0')}
            </span>
          )}
          <span className="text-faint">{String(visible.length).padStart(3, '0')} frames</span>
        </span>
      </div>
    </div>
  )
}
