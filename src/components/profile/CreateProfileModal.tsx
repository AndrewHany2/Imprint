import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/shared/Button'

interface Props {
  open: boolean
  onClose: () => void
  onCreateInstant: () => void
  onCreateProfessional: () => void
}

function SampleGrid() {
  return (
    <div className="grid grid-cols-3 gap-1">
      {Array.from({ length: 9 }).map((_, i) => (
        <div
          key={i}
          className="aspect-square rounded-sm"
          style={{ background: `hsl(${(i * 40) % 360} 30% ${30 + (i % 3) * 8}%)` }}
        />
      ))}
    </div>
  )
}

export function CreateProfileModal({
  open,
  onClose,
  onCreateInstant,
  onCreateProfessional,
}: Props) {
  return (
    <Modal open={open} onClose={onClose} width="max-w-4xl">
      <div className="p-6">
        <h2 className="mb-1 text-lg font-semibold">Start Editing</h2>
        <p className="mb-6 text-sm text-muted">Choose how you want to create your AI Profile.</p>

        <div className="grid grid-cols-2 gap-4">
          {/* Professional */}
          <div className="flex flex-col rounded-[4px] border border-ink-600 bg-ink-700 p-5">
            <div className="mb-3 flex items-center gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide">
                Professional AI Profile
              </h3>
              <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] text-accent">
                Recommended
              </span>
            </div>
            <SampleGrid />
            <div className="mt-3 text-sm font-medium">One Consistent Style</div>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-muted">
              Upload at least 2,500 of your own edited images from Lightroom or Capture One to train
              an AI Profile that mirrors your editing style.
            </p>
            <Button variant="secondary" className="mt-4" onClick={onCreateProfessional}>
              Create
            </Button>
          </div>

          {/* Instant */}
          <div className="flex flex-col rounded-[4px] border border-ink-600 bg-ink-700 p-5">
            <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide">
              Instant AI Profile
            </h3>
            <SampleGrid />
            <div className="mt-3 text-sm font-medium">Portus 4800 AI Profile</div>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-muted">
              Upload your favorite Lightroom preset to create an AI Profile in just a couple of
              minutes and edit your images in the same style.
            </p>
            <Button className="mt-4" onClick={onCreateInstant}>
              Create
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
