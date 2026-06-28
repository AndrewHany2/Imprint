import React from 'react'

type Variant = 'primary' | 'secondary' | 'ghost'

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
}

const styles: Record<Variant, string> = {
  // Amber is light, so primary takes dark ink text for legibility.
  primary: 'bg-accent hover:bg-accent-hover text-ink-900 font-semibold',
  secondary: 'bg-ink-600 hover:bg-ink-500 text-paper',
  ghost: 'bg-transparent hover:bg-ink-600 text-muted hover:text-paper border border-ink-500',
}

export function Button({ variant = 'primary', className = '', ...rest }: Props) {
  return (
    <button
      {...rest}
      className={`no-drag rounded-[3px] px-4 py-2 text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${styles[variant]} ${className}`}
    />
  )
}
