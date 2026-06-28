import React from 'react'

interface Props {
  open: boolean
  onClose?: () => void
  children: React.ReactNode
  width?: string
}

export function Modal({ open, onClose, children, width = 'max-w-3xl' }: Props) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
      onClick={onClose}
    >
      <div
        className={`view-in relative w-full ${width} mx-4 rounded-[4px] bg-ink-800 border border-ink-500 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && (
          <button
            onClick={onClose}
            className="absolute right-3 top-3 z-10 h-7 w-7 rounded-full text-muted hover:bg-ink-600 hover:text-paper"
            aria-label="Close"
          >
            ✕
          </button>
        )}
        {children}
      </div>
    </div>
  )
}
