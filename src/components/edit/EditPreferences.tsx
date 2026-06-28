import { useState } from 'react'
import { useProfileStore } from '@/store/useProfileStore'
import { useImagesStore } from '@/store/useImagesStore'
import { Button } from '@/components/shared/Button'

const DOT_COLORS = ['#e8a24a', '#76c99a', '#c98a55', '#b9a98f']
const COLOR_PROFILES = ['Adobe Color', 'Camera Standard', 'Camera Neutral', 'wedding sunny,01']

const BASE_STYLES = [
  'True to Color',
  'Light and Airy',
  'Editorial',
  "Mastin's Fuji 400",
  'Bold and Colorful',
]

const avg3 = (a: number, b: number, c: number) => Math.round((a + b + c) / 3)

export function EditPreferences() {
  const profiles = useProfileStore((s) => s.profiles)
  const activeProfileId = useProfileStore((s) => s.activeProfileId)
  const setActive = useProfileStore((s) => s.setActive)
  const aiOptions = useProfileStore((s) => s.aiOptions)
  const setAiOption = useProfileStore((s) => s.setAiOption)
  const sessionId = useImagesStore((s) => s.sessionId)
  const refreshImages = useImagesStore((s) => s.refresh)
  const bumpVersion = useImagesStore((s) => s.bumpVersion)

  const [open, setOpen] = useState(false)
  const [colorOpen, setColorOpen] = useState(false)
  const [colorProfile, setColorProfile] = useState<string | null>(null)
  const [cropOnly, setCropOnly] = useState(false)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [applying, setApplying] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  // The base preset queued for "Edit All Photos". Mutually exclusive with an
  // active AI profile — picking one clears the other.
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null)

  const active = profiles.find((p) => p.id === activeProfileId)
  // Either an AI profile or a base preset must be chosen before we can edit all.
  const canEditAll = activeProfileId != null || selectedPreset != null

  let applyLabel = 'Edit All Photos'
  if (applying) applyLabel = progress ? `Applying… ${progress.done}/${progress.total}` : 'Applying…'

  // Select a base preset for the "Edit All Photos" action (toggle off if it's
  // already selected). Choosing a preset clears any active AI profile.
  const pickPreset = (key: string) => {
    setSelectedPreset((cur) => (cur === key ? null : key))
    setActive(null)
    setCropOnly(false)
  }

  // Apply whichever edit is chosen — AI profile takes precedence, otherwise the
  // selected base preset — to every photo in the session.
  const editAll = async () => {
    if (sessionId == null || applying) return
    setApplying(true)
    setStatus(null)
    setProgress(null)
    const unsub = window.api.onApplyProgress((p) => setProgress(p))
    try {
      if (activeProfileId != null) {
        const res = await window.api.applyProfile(sessionId, activeProfileId)
        if (res.mode === 'learned') {
          setStatus(
            `Applied learned profile to ${res.applied} photo(s) (trained from ${res.trainedFrom} edits)`
          )
        } else if (res.needed > 0) {
          setStatus(`Applied base recipe — edit ${res.needed} more photo(s) to train`)
        } else {
          setStatus(`Applied base recipe to ${res.applied} photo(s)`)
        }
      } else if (selectedPreset != null) {
        await window.api.applyPreset(sessionId, selectedPreset)
        setStatus('Applied preset to all photos')
      } else {
        return
      }
      await refreshImages()
      bumpVersion() // refresh the open image's sliders to the applied values
    } finally {
      unsub()
      setProgress(null)
      setApplying(false)
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="mb-1.5 text-xs font-semibold text-paper/80">Aftershoot Presets</div>
        <div className="grid grid-cols-2 gap-1.5">
          {BASE_STYLES.map((s) => (
            <button
              key={s}
              onClick={() => pickPreset(s)}
              disabled={sessionId == null}
              aria-pressed={selectedPreset === s}
              className={`rounded-[3px] px-2 py-1.5 text-left text-xs text-paper hover:bg-ink-600 disabled:opacity-50 ${
                selectedPreset === s ? 'bg-accent text-ink-900' : 'bg-ink-700'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="mt-1 text-[10px] text-faint">
          Select a preset, then “Edit All Photos” to apply it to every photo.
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold text-paper/80">AI Profile</div>
        <div className="relative">
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-[3px] bg-ink-700 px-3 py-2 text-left text-sm text-paper hover:bg-ink-600"
          >
            <span>{active ? active.name : cropOnly ? 'Crop & Straighten only' : 'Choose AI Profile'}</span>
            <span className="text-faint">▾</span>
          </button>
          {open && (
            <div className="absolute z-10 mt-1 w-full rounded-[3px] border border-ink-600 bg-ink-800 py-1 shadow-xl">
              <button
                onClick={() => {
                  setActive(null)
                  setCropOnly(false)
                  setOpen(false)
                }}
                className="block w-full px-3 py-1.5 text-left text-xs text-muted hover:bg-ink-700"
              >
                Ignore AI Profiles…
              </button>
              <button
                onClick={() => {
                  setActive(null)
                  setSelectedPreset(null)
                  setCropOnly(true)
                  setOpen(false)
                }}
                className="block w-full px-3 py-1.5 text-left text-xs text-muted hover:bg-ink-700"
              >
                Crop &amp; Straighten only
              </button>
              {profiles.length > 0 && (
                <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-faint">
                  Instant Profiles
                </div>
              )}
              {profiles.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setActive(p.id)
                    setSelectedPreset(null)
                    setCropOnly(false)
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-paper hover:bg-ink-700"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-[2px]"
                    style={{ background: DOT_COLORS[i % DOT_COLORS.length] }}
                  />
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="mono text-[9px] text-faint">{p.profile_type}</span>
                  <span className="mono text-[9px] text-accent">WB Updated</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {active && (
          <>
            <button
              onClick={() => setCustomizeOpen((o) => !o)}
              className="mt-2 text-xs text-accent hover:underline"
            >
              {customizeOpen ? 'Hide adjustments' : 'Customize Profile'}
            </button>
            {customizeOpen && (
              <div className="mono mt-2 space-y-1 rounded-[3px] border border-ink-600 bg-ink-700 p-2.5 text-[11px] text-muted">
                {active.base_preset && (
                  <div className="flex justify-between">
                    <span>BASE</span>
                    <span className="text-paper/80">{active.base_preset}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>TEMP</span>
                  <span className="text-accent">
                    {avg3(active.temperature_1, active.temperature_2, active.temperature_3)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>TINT</span>
                  <span className="text-accent">
                    {avg3(active.tint_1, active.tint_2, active.tint_3)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>EXP</span>
                  <span className="text-accent">
                    {avg3(active.exposure_1, active.exposure_2, active.exposure_3)}
                  </span>
                </div>
                <div className="pt-1 text-[10px] text-faint">Adjust the sliders below to refine.</div>
              </div>
            )}
          </>
        )}
      </div>

      <div>
        <div className="mb-1.5 text-xs font-semibold text-paper/80">Color Profile</div>
        <div className="relative">
          <button
            onClick={() => setColorOpen((o) => !o)}
            className="flex w-full items-center justify-between rounded-[3px] bg-ink-700 px-3 py-2 text-left text-sm hover:bg-ink-600"
          >
            <span className={colorProfile ? 'text-paper' : 'text-muted'}>
              {colorProfile ?? 'Select Color Profile'}
            </span>
            <span className="text-faint">▾</span>
          </button>
          {colorOpen && (
            <div className="absolute z-10 mt-1 w-full rounded-[3px] border border-ink-600 bg-ink-800 py-1 shadow-xl">
              {COLOR_PROFILES.map((c) => (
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
      </div>

      <div className="space-y-2">
        {(
          [
            ['AI Cropping', 'cropping'],
            ['AI Straightening', 'straightening'],
            ['AI Masking', 'masking'],
          ] as const
        ).map(([label, key]) => (
          <div key={key} className="flex items-center justify-between">
            <span className="text-sm text-paper/80">{label}</span>
            <button
              role="switch"
              aria-checked={aiOptions[key]}
              aria-label={label}
              onClick={() => setAiOption(key, !aiOptions[key])}
              className={`h-5 w-9 rounded-sm p-0.5 transition-colors ${
                aiOptions[key] ? 'bg-accent' : 'bg-ink-600'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-[2px] bg-paper transition-transform ${
                  aiOptions[key] ? 'translate-x-4' : ''
                }`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Button onClick={editAll} disabled={applying || !canEditAll} className="w-full">
          {applyLabel}
        </Button>
        {status && <div className="text-[10px] text-faint">{status}</div>}
      </div>
    </div>
  )
}
