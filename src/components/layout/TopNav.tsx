import { useAppStore, SORT_LABELS, type Tab } from '@/store/useAppStore'
import { useImagesStore } from '@/store/useImagesStore'
import { Button } from '@/components/shared/Button'

const TABS: Tab[] = ['IMPORT', 'CULL', 'EDIT', 'RETOUCH']

interface Props {
  onAddImages: () => void
  onExport: () => void
}

export function TopNav({ onAddImages, onExport }: Readonly<Props>) {
  const { tab, setTab, gridView, setGridView } = useAppStore()
  const filtersVisible = useAppStore((s) => s.filtersVisible)
  const toggleFilters = useAppStore((s) => s.toggleFilters)
  const sort = useAppStore((s) => s.sort)
  const cycleSort = useAppStore((s) => s.cycleSort)
  const images = useImagesStore((s) => s.images)
  const selectedId = useImagesStore((s) => s.selectedId)
  const viewedIndex = Math.max(0, images.findIndex((i) => i.id === selectedId)) + 1
  const counter = images.length
    ? `${String(viewedIndex).padStart(3, '0')}/${String(images.length).padStart(3, '0')}`
    : '000/000'

  return (
    <div className="drag-region flex flex-col bg-ink-900">
      {/* Trial strip — slim safelight bar, not a loud banner */}
      <div className="no-drag flex items-center justify-center gap-2 border-b border-ink-700 bg-[var(--trial)] py-1 text-[11px]">
        <span className="text-accent">●</span>
        <span className="mono text-accent">TRIAL · 7 DAYS LEFT</span>
        <span className="text-faint">—</span>
        <button className="text-accent underline-offset-2 hover:underline">Upgrade</button>
      </div>

      <div className="flex items-center border-b border-ink-700 px-4 h-12">
        {/* Left controls */}
        <div className="no-drag flex items-center gap-1">
          <button
            onClick={() => setGridView(true)}
            className={`h-8 w-8 rounded-[3px] text-sm ${gridView ? 'bg-ink-600 text-paper' : 'text-faint hover:bg-ink-700'}`}
            title="Grid view"
          >
            ▦
          </button>
          <button
            onClick={() => setGridView(false)}
            className={`h-8 w-8 rounded-[3px] text-sm ${!gridView ? 'bg-ink-600 text-paper' : 'text-faint hover:bg-ink-700'}`}
            title="List view"
          >
            ☰
          </button>
          <button
            onClick={toggleFilters}
            className={`h-8 w-8 rounded-[3px] text-sm ${
              filtersVisible ? 'bg-ink-600 text-paper' : 'text-faint hover:bg-ink-700'
            }`}
            title="Toggle filters"
          >
            ⚲
          </button>
          <button
            onClick={cycleSort}
            className="h-8 w-8 rounded-[3px] text-faint hover:bg-ink-700"
            title={`Sort: ${SORT_LABELS[sort]}`}
          >
            ⇅
          </button>
          <Button variant="secondary" onClick={onAddImages} className="ml-2">
            + Add Images
          </Button>
        </div>

        {/* Center: mode dial */}
        <div className="no-drag flex flex-1 items-center justify-center gap-7">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative py-3 text-xs tracking-[0.18em] transition-colors mono ${
                tab === t ? 'text-paper' : 'text-faint hover:text-muted'
              }`}
            >
              {t}
              {tab === t && (
                <span className="absolute -bottom-px left-1/2 h-0.5 w-5 -translate-x-1/2 bg-accent" />
              )}
            </button>
          ))}
        </div>

        {/* Right: readout + actions */}
        <div className="no-drag flex items-center gap-3">
          <span className="mono text-[11px] text-muted">▤ {counter}</span>
          {tab === 'EDIT' && (
            <>
              <Button variant="ghost">Create Gallery</Button>
              <Button variant="primary" onClick={onExport}>
                Export
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
