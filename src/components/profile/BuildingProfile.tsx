import { useEffect, useState } from 'react'

interface Props {
  onDone: () => void
}

// Simulated 2–4s build with an animated progress bar inside a rainbow glow border.
export function BuildingProfile({ onDone }: Props) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const duration = 2600
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const pct = Math.min(100, ((now - start) / duration) * 100)
      setProgress(pct)
      if (pct < 100) {
        raf = requestAnimationFrame(tick)
      } else {
        setTimeout(onDone, 350)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [onDone])

  return (
    <div className="rainbow-glow p-8 text-center">
      <h2 className="text-lg font-semibold">Building your Instant AI Profile</h2>
      <p className="mt-1 text-sm text-muted">This will only take a few seconds…</p>
      <div className="mx-auto mt-6 h-2 w-full max-w-md overflow-hidden rounded-[2px] bg-ink-700">
        <div
          className="h-full rounded-[2px] bg-gradient-to-r from-accent to-accent-hover transition-[width] duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="mono mt-2 text-xs text-faint">{Math.round(progress)}%</div>
    </div>
  )
}
