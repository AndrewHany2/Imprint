import { useImagesStore } from '@/store/useImagesStore'

// Encapsulates the folder-pick → import → refresh flow used by the top nav.
export function useImageImport() {
  const setSession = useImagesStore((s) => s.setSession)
  const setLoading = useImagesStore((s) => s.setLoading)
  const refresh = useImagesStore((s) => s.refresh)

  const importFolder = async () => {
    const paths = await window.api.pickFolder()
    if (!paths || paths.length === 0) return
    setLoading(true)
    try {
      const { sessionId } = await window.api.importFolder(paths)
      setSession(sessionId)
      await window.api.setLastSession(sessionId)
      await refresh()
    } finally {
      setLoading(false)
    }
  }

  return { importFolder }
}
