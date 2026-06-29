import { contextBridge, ipcRenderer } from 'electron'

const api = {
  // images
  pickFolder: (): Promise<string[] | null> => ipcRenderer.invoke('images:pick-folder'),
  importFolder: (paths: string[]) => ipcRenderer.invoke('images:import-folder', paths),
  getImages: (sessionId: number) => ipcRenderer.invoke('images:get-all', sessionId),
  getThumbnail: (imagePath: string): Promise<string | null> =>
    ipcRenderer.invoke('images:get-thumbnail', imagePath),
  getPreview: (filePath: string): Promise<string | null> =>
    ipcRenderer.invoke('images:get-preview', filePath),
  latestSession: () => ipcRenderer.invoke('images:latest-session'),
  // Subscribe to background thumbnail completion; returns an unsubscribe fn.
  onThumbnailReady: (cb: (p: { id: number; thumbnail_path: string }) => void) => {
    const listener = (_e: unknown, payload: { id: number; thumbnail_path: string }) => cb(payload)
    ipcRenderer.on('images:thumbnail-ready', listener)
    return () => ipcRenderer.removeListener('images:thumbnail-ready', listener)
  },
  // Subscribe to background metadata completion; returns an unsubscribe fn.
  onMetadataReady: (
    cb: (p: {
      id: number
      orientation: string | null
      width: number | null
      height: number | null
      captured_at: string | null
    }) => void
  ) => {
    const listener = (_e: unknown, payload: Parameters<typeof cb>[0]) => cb(payload)
    ipcRenderer.on('images:metadata-ready', listener)
    return () => ipcRenderer.removeListener('images:metadata-ready', listener)
  },

  // profiles
  createInstantProfile: (input: unknown) => ipcRenderer.invoke('profiles:create-instant', input),
  getProfiles: () => ipcRenderer.invoke('profiles:get-all'),
  deleteProfile: (id: number) => ipcRenderer.invoke('profiles:delete', id),
  pickPreset: () => ipcRenderer.invoke('profiles:pick-preset'),

  // culling
  runCulling: (sessionId: number) => ipcRenderer.invoke('culling:run', sessionId),
  setRating: (imageId: number, rating: number) =>
    ipcRenderer.invoke('culling:set-rating', imageId, rating),
  setCull: (imageId: number, value: number) => ipcRenderer.invoke('culling:set-cull', imageId, value),

  // edit
  getAdjustments: (imageId: number) => ipcRenderer.invoke('edit:get-adjustments', imageId),
  saveAdjustments: (adj: unknown) => ipcRenderer.invoke('edit:save-adjustments', adj),
  saveCrop: (imageId: number, crop: { crop_x: number; crop_y: number; crop_w: number; crop_h: number; straighten: number }) =>
    ipcRenderer.invoke('edit:save-crop', imageId, crop),
  applyProfile: (sessionId: number, profileId: number) =>
    ipcRenderer.invoke('edit:apply-profile', sessionId, profileId),
  onApplyProgress: (cb: (p: { done: number; total: number }) => void) => {
    const listener = (_e: unknown, payload: { done: number; total: number }) => cb(payload)
    ipcRenderer.on('images:apply-progress', listener)
    return () => ipcRenderer.removeListener('images:apply-progress', listener)
  },
  applyPreset: (sessionId: number, presetKey: string) =>
    ipcRenderer.invoke('edit:apply-preset', sessionId, presetKey),

  // export
  exportXmp: (sessionId: number) => ipcRenderer.invoke('export:xmp', sessionId),
  exportImages: (
    sessionId: number,
    opts: { dir: string; format: 'jpeg' | 'png'; quality: number; resizeLongEdge: number | null }
  ) => ipcRenderer.invoke('export:images', sessionId, opts),
  pickExportDir: () => ipcRenderer.invoke('export:pick-dir'),
  onExportProgress: (cb: (p: { done: number; total: number }) => void) => {
    const l = (_e: unknown, p: { done: number; total: number }) => cb(p)
    ipcRenderer.on('export:progress', l)
    return () => ipcRenderer.removeListener('export:progress', l)
  },

  // settings
  getLastSession: (): Promise<number | null> => ipcRenderer.invoke('settings:get-last-session'),
  setLastSession: (id: number) => ipcRenderer.invoke('settings:set-last-session', id),

  // auto-update
  onUpdateDownloaded: (cb: (p: { version: string }) => void) => {
    const listener = (_e: unknown, payload: { version: string }) => cb(payload)
    ipcRenderer.on('update:downloaded', listener)
    return () => ipcRenderer.removeListener('update:downloaded', listener)
  },
  restartToUpdate: () => ipcRenderer.invoke('update:restart'),
}

contextBridge.exposeInMainWorld('api', api)

export type AppApi = typeof api
