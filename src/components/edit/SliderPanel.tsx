import { useState } from 'react'
import { SliderGroup } from './SliderGroup'
import { SliderRow } from './SliderRow'
import {
  HSL_COLORS,
  type EditAdjustment,
  type HslChannel,
  type HslColor,
  type HslKey,
  type SliderKey,
} from '@/types/edit'

export type GroupKey = 'colorProfile' | 'whiteBalance' | 'light' | 'presence' | 'hsl'

interface Props {
  adj: EditAdjustment
  onChange: (key: SliderKey, value: number) => void
  onReset: (keys: SliderKey[]) => void
  muted: Set<GroupKey>
  onToggleMute: (key: GroupKey) => void
}

const PRESETS = ['None', 'Soft Portrait', 'Punchy', 'Faded Film', 'B&W Classic']
const SLIDER_PROFILES = ['wedding sunny,01', 'golden hour', 'studio neutral']

const CHANNEL_LABEL: Record<HslChannel, string> = { hue: 'Hue', sat: 'Saturation', lum: 'Luminance' }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const hslKey = (color: HslColor, channel: HslChannel): HslKey => `hsl_${color}_${channel}`

export function SliderPanel({ adj, onChange, onReset, muted, onToggleMute }: Props) {
  const [preset, setPreset] = useState(PRESETS[0])
  const [presetOpen, setPresetOpen] = useState(false)
  const [colorProfile, setColorProfile] = useState(SLIDER_PROFILES[0])
  const [colorOpen, setColorOpen] = useState(false)
  const [hslTab, setHslTab] = useState<HslChannel | 'all'>('hue')

  const eyeProps = (key: GroupKey) => ({
    showEye: true,
    eyeActive: !muted.has(key),
    onToggleEye: () => onToggleMute(key),
  })

  const hslChannels: HslChannel[] = hslTab === 'all' ? ['hue', 'sat', 'lum'] : [hslTab]
  const hslKeys: HslKey[] = HSL_COLORS.flatMap((c) => hslChannels.map((ch) => hslKey(c, ch)))

  return (
    <div className="overflow-y-auto">
      <SliderGroup title="Histogram" badge="Coming Soon" defaultOpen={false} />

      <SliderGroup title="Presets" defaultOpen={false}>
        <div className="relative">
          <button
            onClick={() => setPresetOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-[2px] bg-ink-700 px-3 py-1.5 text-left text-xs text-paper hover:bg-ink-600"
          >
            <span className={preset === 'None' ? 'text-muted' : ''}>
              {preset === 'None' ? 'Select Preset' : preset}
            </span>
            <span className="text-faint">▾</span>
          </button>
          {presetOpen && (
            <div className="absolute z-10 mt-1 w-full rounded-[2px] border border-ink-600 bg-ink-800 py-1 shadow-xl">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    setPreset(p)
                    setPresetOpen(false)
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-paper hover:bg-ink-700"
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      </SliderGroup>

      <SliderGroup
        title="Color Profile"
        {...eyeProps('colorProfile')}
        onReset={() => setColorProfile(SLIDER_PROFILES[0])}
        defaultOpen={false}
      >
        <div className="relative">
          <button
            onClick={() => setColorOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-[2px] bg-ink-700 px-3 py-1.5 text-left text-xs text-paper hover:bg-ink-600"
          >
            <span>{colorProfile}</span>
            <span className="text-faint">▾</span>
          </button>
          {colorOpen && (
            <div className="absolute z-10 mt-1 w-full rounded-[2px] border border-ink-600 bg-ink-800 py-1 shadow-xl">
              {SLIDER_PROFILES.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setColorProfile(c)
                    setColorOpen(false)
                  }}
                  className="block w-full px-3 py-1.5 text-left text-xs text-paper hover:bg-ink-700"
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      </SliderGroup>

      <SliderGroup
        title="White Balance"
        {...eyeProps('whiteBalance')}
        onReset={() => onReset(['temperature', 'tint'])}
      >
        <div className="mb-2 flex items-center gap-3">
          <span className="w-20 shrink-0 text-xs text-muted">White Balance</span>
          <button className="flex-1 rounded-[2px] bg-ink-700 px-2 py-1 text-left text-xs text-muted">
            Custom ▾
          </button>
        </div>
        <SliderRow
          label="Temperature"
          value={adj.temperature}
          min={2000}
          max={12000}
          track="temp"
          absolute
          onChange={(v) => onChange('temperature', v)}
        />
        <SliderRow label="Tint" value={adj.tint} track="tint" onChange={(v) => onChange('tint', v)} />
      </SliderGroup>

      <SliderGroup
        title="Light"
        {...eyeProps('light')}
        onReset={() => onReset(['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks'])}
      >
        <SliderRow
          label="Exposure"
          value={adj.exposure}
          min={-5}
          max={5}
          step={0.01}
          onChange={(v) => onChange('exposure', v)}
        />
        <SliderRow label="Contrast" value={adj.contrast} onChange={(v) => onChange('contrast', v)} />
        <SliderRow
          label="Highlights"
          value={adj.highlights}
          onChange={(v) => onChange('highlights', v)}
        />
        <SliderRow label="Shadows" value={adj.shadows} onChange={(v) => onChange('shadows', v)} />
        <SliderRow label="Whites" value={adj.whites} onChange={(v) => onChange('whites', v)} />
        <SliderRow label="Blacks" value={adj.blacks} onChange={(v) => onChange('blacks', v)} />
      </SliderGroup>

      <SliderGroup
        title="Presence"
        {...eyeProps('presence')}
        onReset={() => onReset(['texture', 'clarity', 'dehaze', 'vibrance', 'saturation'])}
      >
        <SliderRow label="Texture" value={adj.texture} onChange={(v) => onChange('texture', v)} />
        <SliderRow label="Clarity" value={adj.clarity} onChange={(v) => onChange('clarity', v)} />
        <SliderRow label="Dehaze" value={adj.dehaze} onChange={(v) => onChange('dehaze', v)} />
        <SliderRow label="Vibrance" value={adj.vibrance} onChange={(v) => onChange('vibrance', v)} />
        <SliderRow
          label="Saturation"
          value={adj.saturation}
          onChange={(v) => onChange('saturation', v)}
        />
      </SliderGroup>

      <SliderGroup title="Curves" badge="Coming Soon" defaultOpen={false} />

      <SliderGroup
        title="HSL"
        {...eyeProps('hsl')}
        onReset={() => onReset(hslKeys)}
        defaultOpen={false}
      >
        <div className="mb-2 flex gap-1">
          {(['hue', 'sat', 'lum', 'all'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setHslTab(t)}
              className={`mono flex-1 rounded-[2px] px-1 py-1 text-[9px] uppercase tracking-wide ${
                hslTab === t ? 'bg-accent text-ink-900' : 'bg-ink-700 text-faint hover:text-paper'
              }`}
            >
              {t === 'all' ? 'All' : CHANNEL_LABEL[t].slice(0, 3)}
            </button>
          ))}
        </div>
        {HSL_COLORS.map((color) =>
          hslChannels.map((ch) => (
            <SliderRow
              key={`${color}_${ch}`}
              label={hslTab === 'all' ? `${cap(color)} ${CHANNEL_LABEL[ch].slice(0, 3)}` : cap(color)}
              value={adj[hslKey(color, ch)]}
              onChange={(v) => onChange(hslKey(color, ch), v)}
            />
          ))
        )}
      </SliderGroup>
    </div>
  )
}
