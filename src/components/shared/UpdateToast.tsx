import { useEffect, useState } from 'react'
import { Button } from './Button'

// Listens for an auto-update being downloaded (emitted by the main process) and
// surfaces a restart prompt. Restarting hands off to electron-updater, which
// quits and installs the new version.
export function UpdateToast() {
  const [version, setVersion] = useState<string | null>(null)

  useEffect(() => {
    if (!window.api?.onUpdateDownloaded) return // browser preview without the bridge
    return window.api.onUpdateDownloaded(({ version }) => setVersion(version))
  }, [])

  if (!version) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-4 rounded-[4px] border border-ink-500 bg-ink-600 px-4 py-3 text-sm text-paper shadow-lg">
      <span>
        Version <span className="font-semibold">{version}</span> is ready to install.
      </span>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => setVersion(null)}>
          Later
        </Button>
        <Button onClick={() => void window.api.restartToUpdate()}>Restart</Button>
      </div>
    </div>
  )
}
