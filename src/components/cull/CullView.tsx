import { useState } from 'react'
import { useImagesStore } from '@/store/useImagesStore'
import { PhotoGrid } from '@/components/import/PhotoGrid'
import { Button } from '@/components/shared/Button'

export function CullView() {
  const sessionId = useImagesStore((s) => s.sessionId)
  const refresh = useImagesStore((s) => s.refresh)
  const images = useImagesStore((s) => s.images)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ selected: number; rejected: number } | null>(null)

  const selected = images.filter((i) => i.culled === 1).length
  const rejected = images.filter((i) => i.culled === -1).length

  const runCull = async () => {
    if (sessionId == null) return
    setRunning(true)
    const res = await window.api.runCulling(sessionId)
    await refresh()
    setResult(res)
    setRunning(false)
  }

  return (
    <div className="flex h-full flex-1">
      <div className="flex-1 overflow-y-auto">
        <PhotoGrid />
      </div>
      <div className="flex h-full w-[340px] flex-col border-l border-ink-700 bg-ink-800 p-5">
        <h2 className="eyebrow mb-4">AI Culling</h2>
        <p className="mb-4 text-xs leading-relaxed text-muted">
          The AI analyzes every frame and keeps roughly the best 40%, setting the rest aside for
          review.
        </p>
        <Button onClick={runCull} disabled={running || !images.length}>
          {running ? 'Analyzing…' : 'Run AI Culling'}
        </Button>
        {(result || selected > 0) && (
          <div className="mono mt-4 space-y-1.5 rounded-[4px] border border-ink-600 bg-ink-700 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-keep">KEEP</span>
              <span>{String(selected).padStart(3, '0')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-faint">REJECT</span>
              <span>{String(rejected).padStart(3, '0')}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
