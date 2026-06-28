import { Slider } from '@/components/shared/Slider'

interface Props {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  track?: 'default' | 'temp' | 'tint'
  // Absolute readouts (e.g. Kelvin temperature) show no +/- sign.
  absolute?: boolean
  onChange: (value: number) => void
}

function format(value: number, absolute: boolean): string {
  const rounded = Math.round(value * 100) / 100
  if (absolute) return `${rounded}`
  if (rounded === 0) return '0'
  return rounded > 0 ? `+${rounded}` : `${rounded}`
}

export function SliderRow({ label, value, min, max, step, track, absolute = false, onChange }: Props) {
  const neutral = absolute ? false : value === 0
  return (
    <div className="group flex items-center gap-3 py-1.5">
      <span className="w-20 shrink-0 text-xs text-muted">{label}</span>
      <Slider value={value} min={min} max={max} step={step} track={track} onChange={onChange} />
      <span
        className={`mono w-12 shrink-0 text-right text-[11px] ${neutral ? 'text-faint' : 'text-accent'}`}
      >
        {format(value, absolute)}
      </span>
    </div>
  )
}
