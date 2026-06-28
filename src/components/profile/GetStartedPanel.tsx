interface Props {
  onEditing: () => void
  onCulling: () => void
}

interface CardProps {
  step: string
  icon: string
  title: string
  desc: string
  onClick?: () => void
}

function Card({ step, icon, title, desc, onClick }: CardProps) {
  return (
    <button
      onClick={onClick}
      className="group w-full rounded-[4px] border border-ink-600 bg-ink-700 p-4 text-left transition-colors hover:border-accent/50 hover:bg-ink-600"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-ink-900 text-base text-accent">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="mono text-[10px] text-faint">{step}</span>
            <span className="text-sm font-semibold text-paper">{title}</span>
          </div>
          <div className="mt-1 text-xs leading-relaxed text-muted">{desc}</div>
        </div>
      </div>
    </button>
  )
}

export function GetStartedPanel({ onEditing, onCulling }: Props) {
  return (
    <div className="flex h-full w-[340px] flex-col border-l border-ink-700 bg-ink-800 p-5">
      <h2 className="eyebrow mb-4">Get Started</h2>
      <div className="space-y-3">
        <Card
          step="01"
          icon="✦"
          title="Culling"
          desc="The AI analyzes and selects your best frames, separating the rest for easier review."
          onClick={onCulling}
        />
        <Card
          step="02"
          icon="≣"
          title="Editing"
          desc="Use a Professional AI Profile or AI Style to handle the bulk of your editing."
          onClick={onEditing}
        />
        <Card
          step="03"
          icon="✎"
          title="Retouching"
          desc="Add the finishing touches to your photos without leaving the app."
        />
      </div>
    </div>
  )
}
