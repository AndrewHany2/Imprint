import { Slider } from '@/components/shared/Slider'
import outdoor1 from '@/assets/examples/outdoor-1.jpg'
import outdoor2 from '@/assets/examples/outdoor-2.jpg'
import outdoor3 from '@/assets/examples/outdoor-3.jpg'
import indoor1 from '@/assets/examples/indoor-1.jpg'
import indoor2 from '@/assets/examples/indoor-2.jpg'
import indoor3 from '@/assets/examples/indoor-3.jpg'

export type AdjustKind = 'exposure' | 'temperature' | 'tint'

const TITLES: Record<AdjustKind, string> = {
  exposure: 'Exposure Adjustments',
  temperature: 'Temperature Adjustments',
  tint: 'Tint Adjustments',
}

// Reference set: 3 outdoor + 3 indoor real photos. The wizard's adjustment
// steps walk through them so the user sees the look on varied scenes.
const OUTDOOR = [
  { src: outdoor1, label: 'Outdoor · Landscape' },
  { src: outdoor2, label: 'Outdoor · Natural Light' },
  { src: outdoor3, label: 'Outdoor · Portrait' },
]
const INDOOR = [
  { src: indoor1, label: 'Indoor · Interior' },
  { src: indoor2, label: 'Indoor · Portrait' },
  { src: indoor3, label: 'Indoor · Available Light' },
]
// Exposure & tint sample the outdoor set; temperature samples the indoor set.
const KIND_SET: Record<AdjustKind, { src: string; label: string }[]> = {
  exposure: OUTDOOR,
  temperature: INDOOR,
  tint: OUTDOOR,
}

interface Props {
  kind: AdjustKind
  index: number // 0..2
  value: number
  onChange: (v: number) => void
}

// Live preview of the slider on a real reference photo. Exposure drives image
// brightness/contrast; temperature and tint drive a warm/cool / green-magenta
// wash whose strength scales with the slider so the shift reads believably.
function previewStyle(kind: AdjustKind, value: number): { filter: string; overlay: string } {
  const v = value / 100 // -1..1
  if (kind === 'exposure') {
    return { filter: `brightness(${1 + v * 0.6}) contrast(${1 + v * 0.12})`, overlay: 'transparent' }
  }
  const a = Math.min(0.4, Math.abs(v) * 0.4)
  if (kind === 'temperature') {
    const rgb = v >= 0 ? '232,162,74' : '74,140,255' // warm amber vs cool blue
    return { filter: 'none', overlay: `rgba(${rgb},${a})` }
  }
  // tint: green (−) ↔ magenta (+)
  const rgb = v >= 0 ? '210,95,210' : '120,205,120'
  return { filter: 'none', overlay: `rgba(${rgb},${a})` }
}

function ReferenceImage({ kind, index, value }: Readonly<{ kind: AdjustKind; index: number; value: number }>) {
  const { filter, overlay } = previewStyle(kind, value)
  const photo = KIND_SET[kind][index]
  return (
    <div className="relative h-64 w-full overflow-hidden rounded bg-ink-900">
      <img
        src={photo.src}
        alt={photo.label}
        className="h-full w-full object-cover transition-[filter] duration-75"
        style={{ filter }}
      />
      {/* White-balance / tint wash */}
      <div className="pointer-events-none absolute inset-0" style={{ background: overlay }} />
      <div className="mono absolute right-2 top-2 rounded-[2px] bg-black/55 px-2 py-1 text-[10px] text-accent">
        ⚠ Not the final edit
      </div>
      <div className="absolute bottom-2 left-2 text-xs text-paper/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
        {photo.label}
      </div>
    </div>
  )
}

export function AdjustStep({ kind, index, value, onChange }: Readonly<Props>) {
  let track: 'temp' | 'tint' | 'default' = 'default'
  if (kind === 'temperature') track = 'temp'
  else if (kind === 'tint') track = 'tint'

  return (
    <div>
      <h2 className="mb-1 text-lg font-semibold">
        {TITLES[kind]} ({index + 1} of 3)
      </h2>
      <p className="mb-4 text-sm text-muted">
        Adjust the slider below to achieve the desired {kind} level for this image.
      </p>
      <ReferenceImage kind={kind} index={index} value={value} />
      <div className="mt-6 px-1">
        <Slider value={value} min={-100} max={100} track={track} onChange={onChange} />
        <div className="mono mt-1 text-right text-xs text-muted">{value}</div>
      </div>
    </div>
  )
}
