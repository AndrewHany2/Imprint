import { useEffect, useState } from 'react'
import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/shared/Button'

interface Props {
  open: boolean
  sessionId: number | null
  onClose: () => void
}

type State =
  | { phase: 'running' }
  | { phase: 'done'; exported: number; total: number; failures: string[] }

export function ExportModal({ open, sessionId, onClose }: Props) {
  const [state, setState] = useState<State>({ phase: 'running' })

  useEffect(() => {
    if (!open || sessionId == null) return
    setState({ phase: 'running' })
    let active = true
    window.api.exportXmp(sessionId).then((res) => {
      if (active) setState({ phase: 'done', ...res })
    })
    return () => {
      active = false
    }
  }, [open, sessionId])

  return (
    <Modal open={open} onClose={state.phase === 'done' ? onClose : undefined} width="max-w-md">
      <div className="p-6 text-center">
        {state.phase === 'running' ? (
          <>
            <h2 className="text-lg font-semibold">Exporting XMP sidecars…</h2>
            <div className="mx-auto mt-5 h-2 w-full overflow-hidden rounded-[2px] bg-ink-700">
              <div className="h-full w-1/2 animate-pulse rounded-[2px] bg-accent" />
            </div>
          </>
        ) : (
          <>
            <div className="mb-2 text-3xl">✅</div>
            <h2 className="text-lg font-semibold">Export Complete</h2>
            <p className="mt-2 text-sm text-muted">
              {state.exported} of {state.total} XMP sidecar files written next to your photos.
            </p>
            {state.failures.length > 0 && (
              <p className="mt-2 text-xs text-danger">{state.failures.length} failed.</p>
            )}
            <Button className="mt-5" onClick={onClose}>
              Done
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
