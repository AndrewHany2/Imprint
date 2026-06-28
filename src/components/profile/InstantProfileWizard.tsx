import { useMemo, useState } from 'react'
import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/shared/Button'
import { AdjustStep } from './AdjustStep'
import { BuildingProfile } from './BuildingProfile'
import { ProfileComplete } from './ProfileComplete'
import { useProfileStore } from '@/store/useProfileStore'
import type { ProfileRecord } from '@/types/profile'

interface Props {
  open: boolean
  onClose: () => void
  onStartEditing: (profile: ProfileRecord) => void
}

const BASE_STYLES = [
  'True to Color',
  'Light and Airy',
  'Editorial',
  "Mastin's Fuji 400",
  'Bold and Colorful',
]

// Each base style previews as a characteristic film-tone gradient.
const STYLE_PREVIEWS: Record<string, string> = {
  'True to Color': 'linear-gradient(135deg, #6b7c6a, #2f3a33)',
  'Light and Airy': 'linear-gradient(135deg, #e7dccb, #b9a98f)',
  Editorial: 'linear-gradient(135deg, #4a443e, #1c1916)',
  "Mastin's Fuji 400": 'linear-gradient(135deg, #c98a55, #5a3a28)',
  'Bold and Colorful': 'linear-gradient(135deg, #c25a3a, #6a2f6a)',
}

type Stage =
  | { type: 'base' }
  | { type: 'upload' }
  | { type: 'name' }
  | { type: 'adjust'; kind: 'exposure' | 'temperature' | 'tint'; index: number }
  | { type: 'building' }
  | { type: 'complete' }

const FLOW: Stage[] = [
  { type: 'base' },
  { type: 'upload' },
  { type: 'name' },
  { type: 'adjust', kind: 'exposure', index: 0 },
  { type: 'adjust', kind: 'exposure', index: 1 },
  { type: 'adjust', kind: 'exposure', index: 2 },
  { type: 'adjust', kind: 'temperature', index: 0 },
  { type: 'adjust', kind: 'temperature', index: 1 },
  { type: 'adjust', kind: 'temperature', index: 2 },
  { type: 'adjust', kind: 'tint', index: 0 },
  { type: 'adjust', kind: 'tint', index: 1 },
  { type: 'adjust', kind: 'tint', index: 2 },
  { type: 'building' },
  { type: 'complete' },
]

export function InstantProfileWizard({ open, onClose, onStartEditing }: Readonly<Props>) {
  const refreshProfiles = useProfileStore((s) => s.refresh)
  const setActiveProfile = useProfileStore((s) => s.setActive)
  const [step, setStep] = useState(0)
  const [baseStyle, setBaseStyle] = useState(BASE_STYLES[0])
  const [presetName, setPresetName] = useState<string | null>(null)
  const [name, setName] = useState('My Instant Profile')
  const [profileType, setProfileType] = useState<'RAW' | 'JPEG'>('RAW')
  const [exposure, setExposure] = useState<[number, number, number]>([0, 0, 0])
  const [temperature, setTemperature] = useState<[number, number, number]>([0, 0, 0])
  const [tint, setTint] = useState<[number, number, number]>([0, 0, 0])
  const [created, setCreated] = useState<ProfileRecord | null>(null)

  const stage = FLOW[step]
  const basedOn = presetName ?? baseStyle

  const reset = () => {
    setStep(0)
    setBaseStyle(BASE_STYLES[0])
    setPresetName(null)
    setName('My Instant Profile')
    setProfileType('RAW')
    setExposure([0, 0, 0])
    setTemperature([0, 0, 0])
    setTint([0, 0, 0])
    setCreated(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const next = () => setStep((s) => Math.min(FLOW.length - 1, s + 1))
  const back = () => setStep((s) => Math.max(0, s - 1))

  const setTriple = (
    setter: (v: [number, number, number]) => void,
    cur: [number, number, number],
    index: number,
    value: number
  ) => {
    const copy = [...cur] as [number, number, number]
    copy[index] = value
    setter(copy)
  }

  const pickPreset = async () => {
    const result = await window.api.pickPreset()
    if (result) setPresetName(result.name)
  }

  const generate = async () => {
    const profile = await window.api.createInstantProfile({
      name,
      preset_name: presetName,
      // When the user uploaded a Lightroom .xmp we don't know its recipe, so no
      // base preset; otherwise the chosen Aftershoot base style drives the look.
      base_preset: presetName ? null : baseStyle,
      profile_type: profileType,
      exposure,
      temperature,
      tint,
    })
    setCreated(profile)
    await refreshProfiles()
    next() // → complete
  }

  const isLastTint = stage.type === 'adjust' && stage.kind === 'tint' && stage.index === 2

  const adjustValue = useMemo(() => {
    if (stage.type !== 'adjust') return 0
    const src = stage.kind === 'exposure' ? exposure : stage.kind === 'temperature' ? temperature : tint
    return src[stage.index]
  }, [stage, exposure, temperature, tint])

  return (
    <Modal open={open} onClose={stage.type === 'building' ? undefined : close} width="max-w-2xl">
      <div className="p-6">
        {stage.type === 'base' && (
          <div>
            <h2 className="mb-1 text-lg font-semibold">No Lightroom Preset?</h2>
            <p className="mb-4 text-sm text-muted">
              Choose a style and we’ll provide a base preset to build an Instant Profile.
            </p>
            <div className="mb-4 flex flex-wrap gap-2">
              {BASE_STYLES.map((s) => (
                <button
                  key={s}
                  onClick={() => setBaseStyle(s)}
                  className={`rounded-[3px] px-3 py-1.5 text-xs ${
                    baseStyle === s ? 'bg-accent text-ink-900' : 'bg-ink-700 text-paper/80'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div
              className="mb-2 h-56 w-full rounded-[4px]"
              style={{ background: STYLE_PREVIEWS[baseStyle] }}
            />
            <div className="mb-4 text-center text-xs text-muted">Preview: {baseStyle}</div>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>
                Use Lightroom Preset
              </Button>
              <Button onClick={next}>Next</Button>
            </div>
          </div>
        )}

        {stage.type === 'upload' && (
          <div>
            <h2 className="mb-1 text-lg font-semibold">Upload a Lightroom Preset</h2>
            <p className="mb-4 text-sm text-muted">
              Select one preset as the base of your Instant AI Profile.
            </p>
            <div
              role="button"
              tabIndex={0}
              onClick={pickPreset}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void pickPreset()
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files[0]
                if (f?.name.toLowerCase().endsWith('.xmp')) setPresetName(f.name.replace(/\.xmp$/i, ''))
              }}
              className="flex h-40 w-full cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed border-ink-500 text-sm text-muted hover:border-accent"
            >
              <span className="text-3xl text-accent">↥</span>
              <span className="mt-2">
                {presetName ? `Selected: ${presetName}` : 'Drag and drop or browse files (.xmp)'}
              </span>
            </div>
            <div className="mt-4 flex justify-between">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Use Aftershoot Preset
                </Button>
                <Button onClick={next} disabled={!presetName}>
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {stage.type === 'name' && (
          <div>
            <h2 className="mb-4 text-lg font-semibold">Name your Instant AI Profile</h2>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-[3px] bg-ink-700 px-3 py-2 text-sm text-paper outline-none focus:ring-1 focus:ring-accent"
              placeholder="Profile name"
            />
            <div className="mt-1 text-xs text-muted">Based on {basedOn}</div>
            <div className="mt-4 flex items-center gap-4 text-sm">
              <span className="text-paper/80">Profile Type:</span>
              {(['RAW', 'JPEG'] as const).map((t) => (
                <label key={t} className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    className="h-3.5 w-3.5 accent-accent"
                    checked={profileType === t}
                    onChange={() => setProfileType(t)}
                  />
                  <span className="text-paper/80">{t}</span>
                </label>
              ))}
            </div>
            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              <Button onClick={next} disabled={!name.trim()}>
                Next
              </Button>
            </div>
          </div>
        )}

        {stage.type === 'adjust' && (
          <div>
            <AdjustStep
              kind={stage.kind}
              index={stage.index}
              value={adjustValue}
              onChange={(v) => {
                if (stage.kind === 'exposure') setTriple(setExposure, exposure, stage.index, v)
                else if (stage.kind === 'temperature')
                  setTriple(setTemperature, temperature, stage.index, v)
                else setTriple(setTint, tint, stage.index, v)
              }}
            />
            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={back}>
                Back
              </Button>
              {isLastTint ? (
                <Button onClick={generate}>Generate Profile</Button>
              ) : (
                <Button onClick={next}>Next</Button>
              )}
            </div>
          </div>
        )}

        {stage.type === 'building' && <BuildingProfile onDone={next} />}

        {stage.type === 'complete' && created && (
          <ProfileComplete
            name={created.name}
            basedOn={basedOn}
            onActivate={() => {
              setActiveProfile(created.id)
              close()
            }}
            onFinish={close}
            onStartEditing={() => {
              const profile = created
              close()
              onStartEditing(profile)
            }}
          />
        )}
      </div>
    </Modal>
  )
}
