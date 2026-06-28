import { Slider } from '@/components/shared/Slider'
import { ASPECTS } from '@/lib/crop'

interface Props {
  straighten: number
  aspect: number | null
  onStraighten: (deg: number) => void
  onAspect: (ratio: number | null, label: string) => void
  onReset: () => void
}

// Active when the panel's stored ratio matches a preset. `null` (Free) matches
// only the explicit Free entry; numeric ratios match with a small tolerance.
function isActive(presetRatio: number | null, aspect: number | null): boolean {
  if (presetRatio === null) return aspect === null
  if (aspect === null) return false
  return Math.abs(presetRatio - aspect) < 1e-4
}

export function CropPanel({ straighten, aspect, onStraighten, onAspect, onReset }: Props) {
  return (
    <div className="space-y-5 p-4">
      {/* Straighten */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-paper/80">
            Straighten
          </span>
          <span className="mono text-[11px] text-accent">{straighten.toFixed(1)}°</span>
        </div>
        <Slider
          value={straighten}
          min={-45}
          max={45}
          step={0.1}
          onChange={onStraighten}
        />
      </div>

      {/* Aspect ratio presets */}
      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-paper/80">
          Aspect Ratio
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {ASPECTS.map((a) => {
            const active = isActive(a.ratio, aspect)
            return (
              <button
                key={a.label}
                onClick={() => onAspect(a.ratio, a.label)}
                className={`rounded-[3px] px-2 py-1.5 text-center text-xs hover:bg-ink-600 ${
                  active ? 'bg-accent text-ink-900' : 'bg-ink-700 text-paper'
                }`}
              >
                {a.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Reset */}
      <button
        onClick={onReset}
        className="w-full rounded-[3px] bg-ink-700 px-3 py-2 text-xs text-paper hover:bg-ink-600"
      >
        Reset crop
      </button>
    </div>
  )
}
