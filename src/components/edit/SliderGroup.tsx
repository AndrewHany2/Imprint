import { useState, type ReactNode } from 'react'

interface Props {
  title: string
  children?: ReactNode
  badge?: string
  showEye?: boolean
  eyeActive?: boolean
  onToggleEye?: () => void
  onReset?: () => void
  defaultOpen?: boolean
}

export function SliderGroup({
  title,
  children,
  badge,
  showEye = false,
  eyeActive = true,
  onToggleEye,
  onReset,
  defaultOpen = true,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="border-b border-ink-700">
      <div className="flex items-center justify-between px-4 py-2.5">
        <button
          onClick={() => setOpen((o) => !o)}
          className="eyebrow flex items-center gap-2 hover:text-paper"
        >
          <span className="text-faint">{open ? '–' : '+'}</span>
          {title}
        </button>
        <div className="flex items-center gap-2 text-faint">
          {badge && (
            <span className="mono rounded-[2px] bg-ink-600 px-1.5 py-0.5 text-[9px] text-muted">
              {badge}
            </span>
          )}
          {showEye && (
            <button
              onClick={onToggleEye}
              className={eyeActive ? 'text-paper' : 'text-faint hover:text-paper'}
              title="Toggle preview"
              aria-pressed={eyeActive}
            >
              {eyeActive ? '◉' : '○'}
            </button>
          )}
          {onReset && (
            <button onClick={onReset} className="hover:text-paper" title="Reset">
              ↺
            </button>
          )}
        </div>
      </div>
      {open && children && <div className="px-4 pb-3">{children}</div>}
    </div>
  )
}
