import { useEffect, useState } from 'react'
import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/shared/Button'

interface Props {
  open: boolean
  sessionId: number | null
  onClose: () => void
}

type ExportResult = { exported: number; total: number; failures: string[]; dir?: string }

type State =
  | { phase: 'setup' }
  | { phase: 'running'; mode: Mode; done: number; total: number }
  | { phase: 'done'; mode: Mode; result: ExportResult }

type Mode = 'rendered' | 'xmp'
type Format = 'jpeg' | 'png'

const DEFAULT_QUALITY = 90
const DEFAULT_RESIZE = 2048

function truncatePath(path: string, max = 44): string {
  if (path.length <= max) return path
  const head = Math.ceil((max - 1) / 2)
  const tail = Math.floor((max - 1) / 2)
  return `${path.slice(0, head)}…${path.slice(path.length - tail)}`
}

export function ExportModal({ open, sessionId, onClose }: Props) {
  const [state, setState] = useState<State>({ phase: 'setup' })

  // Setup-phase selections (local state with sensible defaults).
  const [mode, setMode] = useState<Mode>('rendered')
  const [format, setFormat] = useState<Format>('jpeg')
  const [quality, setQuality] = useState(DEFAULT_QUALITY)
  const [resizeEnabled, setResizeEnabled] = useState(false)
  const [resizeLongEdge, setResizeLongEdge] = useState(DEFAULT_RESIZE)
  const [dir, setDir] = useState<string | null>(null)

  // Reset to a fresh SETUP each time the modal opens so reopening after a
  // finished export starts clean.
  useEffect(() => {
    if (!open) return
    setState({ phase: 'setup' })
    setMode('rendered')
    setFormat('jpeg')
    setQuality(DEFAULT_QUALITY)
    setResizeEnabled(false)
    setResizeLongEdge(DEFAULT_RESIZE)
    setDir(null)
  }, [open])

  // Drive the export while in the RUNNING phase.
  useEffect(() => {
    if (state.phase !== 'running' || sessionId == null) return
    let active = true
    let unsubscribe: (() => void) | undefined

    if (state.mode === 'rendered') {
      unsubscribe = window.api.onExportProgress((p) => {
        if (active) {
          setState((s) =>
            s.phase === 'running' ? { ...s, done: p.done, total: p.total } : s,
          )
        }
      })
      window.api
        .exportImages(sessionId, {
          dir: dir!,
          format,
          quality,
          resizeLongEdge: resizeEnabled ? resizeLongEdge : null,
        })
        .then((res) => {
          if (active) setState({ phase: 'done', mode: 'rendered', result: res })
        })
    } else {
      window.api.exportXmp(sessionId).then((res) => {
        if (active) setState({ phase: 'done', mode: 'xmp', result: res })
      })
    }

    return () => {
      active = false
      unsubscribe?.()
    }
    // We intentionally snapshot the selections at the moment we entered RUNNING.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase])

  async function chooseFolder() {
    const picked = await window.api.pickExportDir()
    if (picked) setDir(picked)
  }

  function startExport() {
    if (mode === 'rendered' && !dir) return
    setState({ phase: 'running', mode, done: 0, total: 0 })
  }

  const running = state.phase === 'running'

  return (
    <Modal open={open} onClose={running ? undefined : onClose} width="max-w-md">
      {state.phase === 'setup' && (
        <div className="p-6">
          <h2 className="text-lg font-semibold text-paper">Export</h2>

          {/* Mode toggle */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <ModeButton
              active={mode === 'rendered'}
              onClick={() => setMode('rendered')}
              title="Rendered images"
              subtitle="Baked JPEG / PNG"
            />
            <ModeButton
              active={mode === 'xmp'}
              onClick={() => setMode('xmp')}
              title="XMP sidecars"
              subtitle=".xmp next to photos"
            />
          </div>

          {mode === 'rendered' ? (
            <div className="mt-5 space-y-4">
              {/* Format */}
              <Field label="Format">
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as Format)}
                  className="w-full rounded-[3px] border border-ink-500 bg-ink-700 px-2 py-1.5 text-sm text-paper focus:border-accent focus:outline-none"
                >
                  <option value="jpeg">JPEG</option>
                  <option value="png">PNG</option>
                </select>
              </Field>

              {/* Quality (JPEG only) */}
              {format === 'jpeg' && (
                <Field label={`Quality — ${quality}`}>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-accent"
                  />
                </Field>
              )}

              {/* Resize */}
              <div>
                <label className="flex items-center gap-2 text-sm text-paper">
                  <input
                    type="checkbox"
                    checked={resizeEnabled}
                    onChange={(e) => setResizeEnabled(e.target.checked)}
                    className="accent-accent"
                  />
                  Resize long edge
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={resizeLongEdge}
                    disabled={!resizeEnabled}
                    onChange={(e) => setResizeLongEdge(Number(e.target.value))}
                    className="w-28 rounded-[3px] border border-ink-500 bg-ink-700 px-2 py-1.5 text-sm text-paper focus:border-accent focus:outline-none disabled:opacity-40"
                  />
                  <span className="text-xs text-faint">
                    {resizeEnabled ? 'px' : 'full size'}
                  </span>
                </div>
              </div>

              {/* Destination */}
              <Field label="Destination">
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={chooseFolder}>
                    Choose folder…
                  </Button>
                  <span
                    className={`min-w-0 flex-1 truncate text-xs ${dir ? 'text-muted' : 'text-faint'}`}
                    title={dir ?? undefined}
                  >
                    {dir ? truncatePath(dir) : 'No folder selected'}
                  </span>
                </div>
              </Field>
            </div>
          ) : (
            <p className="mt-5 text-sm text-muted">
              Writes <span className="text-paper">.xmp</span> sidecar files next to each
              photo, recording your edits without altering the originals. No destination
              folder needed.
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={startExport} disabled={mode === 'rendered' && !dir}>
              Export
            </Button>
          </div>
        </div>
      )}

      {state.phase === 'running' && (
        <div className="p-6 text-center">
          {state.mode === 'rendered' ? (
            <>
              <h2 className="text-lg font-semibold text-paper">
                {state.total > 0
                  ? `Exporting ${state.done}/${state.total}…`
                  : 'Exporting…'}
              </h2>
              <div className="mx-auto mt-5 h-2 w-full overflow-hidden rounded-[2px] bg-ink-700">
                <div
                  className="h-full rounded-[2px] bg-accent transition-[width] duration-200"
                  style={{
                    width:
                      state.total > 0
                        ? `${Math.round((state.done / state.total) * 100)}%`
                        : '0%',
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-paper">
                Exporting XMP sidecars…
              </h2>
              <div className="mx-auto mt-5 h-2 w-full overflow-hidden rounded-[2px] bg-ink-700">
                <div className="h-full w-1/2 animate-pulse rounded-[2px] bg-accent" />
              </div>
            </>
          )}
        </div>
      )}

      {state.phase === 'done' && (
        <div className="p-6 text-center">
          <div className="mb-2 text-3xl">✅</div>
          <h2 className="text-lg font-semibold text-paper">Export Complete</h2>
          <p className="mt-2 text-sm text-muted">
            {state.result.exported} of {state.result.total} images exported
            {state.mode === 'xmp' ? ' as XMP sidecars' : ''}.
          </p>
          {state.mode === 'rendered' && state.result.dir && (
            <p className="mt-1 truncate text-xs text-faint" title={state.result.dir}>
              {truncatePath(state.result.dir)}
            </p>
          )}
          {state.result.failures.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-danger">{state.result.failures.length} failed</p>
              <div className="mt-1 max-h-20 overflow-y-auto rounded-[3px] bg-ink-700 px-2 py-1 text-left">
                {state.result.failures.slice(0, 2).map((msg, i) => (
                  <p key={i} className="truncate text-[11px] text-faint" title={msg}>
                    {msg}
                  </p>
                ))}
              </div>
            </div>
          )}
          <Button className="mt-5" onClick={onClose}>
            Done
          </Button>
        </div>
      )}
    </Modal>
  )
}

function ModeButton({
  active,
  onClick,
  title,
  subtitle,
}: {
  active: boolean
  onClick: () => void
  title: string
  subtitle: string
}) {
  return (
    <button
      onClick={onClick}
      className={`no-drag rounded-[3px] border px-3 py-2 text-left transition-colors ${
        active
          ? 'border-accent bg-ink-700 text-paper'
          : 'border-ink-500 bg-ink-800 text-muted hover:bg-ink-700'
      }`}
    >
      <div className="text-sm font-medium">{title}</div>
      <div className="text-[11px] text-faint">{subtitle}</div>
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-faint">
        {label}
      </div>
      {children}
    </div>
  )
}
