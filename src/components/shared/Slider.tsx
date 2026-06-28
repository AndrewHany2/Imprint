interface Props {
  value: number
  min?: number
  max?: number
  step?: number
  onChange: (value: number) => void
  track?: 'default' | 'temp' | 'tint'
  className?: string
}

export function Slider({
  value,
  min = -100,
  max = 100,
  step = 1,
  onChange,
  track = 'default',
  className = '',
}: Props) {
  const trackClass = track === 'temp' ? 'temp-track' : track === 'tint' ? 'tint-track' : ''
  return (
    <input
      type="range"
      className={`as-slider w-full ${trackClass} ${className}`}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}
