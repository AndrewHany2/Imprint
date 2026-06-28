import { Button } from '@/components/shared/Button'

interface Props {
  name: string
  basedOn: string
  onActivate: () => void
  onFinish: () => void
  onStartEditing: () => void
}

export function ProfileComplete({ name, basedOn, onActivate, onFinish, onStartEditing }: Readonly<Props>) {
  return (
    <div className="p-8 text-center">
      <h2 className="mb-6 text-lg font-semibold">Profile Complete!</h2>
      <div className="mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-[4px] bg-accent text-4xl font-bold text-ink-900">
        🅰
      </div>
      <div className="text-base font-medium">{name}</div>
      <div className="mono text-xs text-muted">Based on {basedOn}</div>
      <div className="mt-8 flex justify-center gap-3">
        <Button variant="ghost" onClick={onActivate}>
          Activate
        </Button>
        <Button variant="secondary" onClick={onFinish}>
          Finish
        </Button>
        <Button onClick={onStartEditing}>Start Editing</Button>
      </div>
    </div>
  )
}
