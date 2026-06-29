import { useEffect, useState } from 'react'
import { TopNav } from '@/components/layout/TopNav'
import { ImportView } from '@/components/import/ImportView'
import { CullView } from '@/components/cull/CullView'
import { EditView } from '@/components/edit/EditView'
import { GetStartedPanel } from '@/components/profile/GetStartedPanel'
import { CreateProfileModal } from '@/components/profile/CreateProfileModal'
import { InstantProfileWizard } from '@/components/profile/InstantProfileWizard'
import { ExportModal } from '@/components/export/ExportModal'
import { Modal } from '@/components/shared/Modal'
import { Button } from '@/components/shared/Button'
import { UpdateToast } from '@/components/shared/UpdateToast'
import { useAppStore } from '@/store/useAppStore'
import { useImagesStore } from '@/store/useImagesStore'
import { useProfileStore } from '@/store/useProfileStore'
import { useImageImport } from '@/hooks/useImageImport'
import type { ProfileRecord } from '@/types/profile'

export default function App() {
  const tab = useAppStore((s) => s.tab)
  const setTab = useAppStore((s) => s.setTab)
  const sessionId = useImagesStore((s) => s.sessionId)
  const setSession = useImagesStore((s) => s.setSession)
  const refreshImages = useImagesStore((s) => s.refresh)
  const setThumbnail = useImagesStore((s) => s.setThumbnail)
  const setMetadata = useImagesStore((s) => s.setMetadata)
  const refreshProfiles = useProfileStore((s) => s.refresh)
  const setActiveProfile = useProfileStore((s) => s.setActive)
  const { importFolder } = useImageImport()

  const [chooserOpen, setChooserOpen] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [proNoticeOpen, setProNoticeOpen] = useState(false)

  // Restore the last opened session on launch (persisted store, with the most
  // recent session as a fallback).
  useEffect(() => {
    if (!window.api) return // browser preview without the Electron bridge
    const load = async () => {
      const lastId = await window.api.getLastSession()
      const restoreId = lastId ?? (await window.api.latestSession())?.id ?? null
      if (restoreId != null) {
        setSession(restoreId)
        await refreshImages()
      }
      await refreshProfiles()
    }
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Apply thumbnails as the background queue completes them.
  useEffect(() => {
    if (!window.api?.onThumbnailReady) return
    return window.api.onThumbnailReady(({ id, thumbnail_path }) => setThumbnail(id, thumbnail_path))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Apply EXIF metadata (orientation/dimensions/date) as it streams in.
  useEffect(() => {
    if (!window.api?.onMetadataReady) return
    return window.api.onMetadataReady(({ id, ...meta }) => setMetadata(id, meta))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openWizard = () => {
    setChooserOpen(false)
    setWizardOpen(true)
  }

  const openProNotice = () => {
    setChooserOpen(false)
    setProNoticeOpen(true)
  }

  const onStartEditing = (profile: ProfileRecord) => {
    setActiveProfile(profile.id)
    setTab('EDIT')
  }

  return (
    <div className="flex h-screen flex-col bg-ink-900 text-paper">
      <TopNav onAddImages={importFolder} onExport={() => setExportOpen(true)} />

      <div className="flex min-h-0 flex-1">
        {tab === 'IMPORT' && (
          <>
            <ImportView />
            <GetStartedPanel
              onEditing={() => setChooserOpen(true)}
              onCulling={() => setTab('CULL')}
            />
          </>
        )}
        {tab === 'CULL' && <CullView />}
        {tab === 'EDIT' && <EditView />}
        {tab === 'RETOUCH' && (
          <div className="flex flex-1 items-center justify-center text-sm text-faint">
            Retouching — Coming Soon
          </div>
        )}
      </div>

      <CreateProfileModal
        open={chooserOpen}
        onClose={() => setChooserOpen(false)}
        onCreateInstant={openWizard}
        onCreateProfessional={openProNotice}
      />
      <Modal open={proNoticeOpen} onClose={() => setProNoticeOpen(false)} width="max-w-md">
        <div className="p-6 text-center">
          <h2 className="text-lg font-semibold">Professional AI Profile</h2>
          <p className="mt-2 text-sm text-muted">
            Professional profiles need at least 2,500 of your own edited images to train. That
            workflow isn’t available yet — try an Instant AI Profile to get started in minutes.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="secondary" onClick={() => setProNoticeOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                setProNoticeOpen(false)
                setWizardOpen(true)
              }}
            >
              Create Instant Profile
            </Button>
          </div>
        </div>
      </Modal>
      <InstantProfileWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onStartEditing={onStartEditing}
      />
      <ExportModal open={exportOpen} sessionId={sessionId} onClose={() => setExportOpen(false)} />
      <UpdateToast />
    </div>
  )
}
