import type { ImageRecord } from './image'
import type { ProfileRecord, CreateProfileInput } from './profile'
import type { EditAdjustment } from './edit'

export interface AppApi {
  pickFolder: () => Promise<string[] | null>
  importFolder: (paths: string[]) => Promise<{ sessionId: number; count: number }>
  getImages: (sessionId: number) => Promise<ImageRecord[]>
  getThumbnail: (imagePath: string) => Promise<string | null>
  getPreview: (filePath: string) => Promise<string | null>
  latestSession: () => Promise<{ id: number; folder_path: string } | null>
  onThumbnailReady: (cb: (p: { id: number; thumbnail_path: string }) => void) => () => void
  onMetadataReady: (
    cb: (p: {
      id: number
      orientation: string | null
      width: number | null
      height: number | null
      captured_at: string | null
    }) => void
  ) => () => void

  createInstantProfile: (input: CreateProfileInput) => Promise<ProfileRecord>
  getProfiles: () => Promise<ProfileRecord[]>
  deleteProfile: (id: number) => Promise<void>
  pickPreset: () => Promise<{ name: string; path: string; exists: boolean } | null>

  runCulling: (sessionId: number) => Promise<{ total: number; selected: number; rejected: number }>
  setRating: (imageId: number, rating: number) => Promise<void>
  setCull: (imageId: number, value: number) => Promise<void>

  getAdjustments: (imageId: number) => Promise<EditAdjustment>
  saveAdjustments: (adj: EditAdjustment) => Promise<void>
  saveCrop: (imageId: number, crop: { crop_x: number; crop_y: number; crop_w: number; crop_h: number; straighten: number }) => Promise<void>
  applyProfile: (
    sessionId: number,
    profileId: number
  ) => Promise<{
    applied: number
    mode: 'learned' | 'recipe'
    trainedFrom: number
    needed: number
  }>
  onApplyProgress: (cb: (p: { done: number; total: number }) => void) => () => void
  applyPreset: (sessionId: number, presetKey: string) => Promise<{ applied: number }>

  exportXmp: (
    sessionId: number
  ) => Promise<{ exported: number; total: number; failures: string[] }>
  exportImages: (
    sessionId: number,
    opts: { dir: string; format: 'jpeg' | 'png'; quality: number; resizeLongEdge: number | null }
  ) => Promise<{ exported: number; total: number; failures: string[]; dir: string }>
  pickExportDir: () => Promise<string | null>
  onExportProgress: (cb: (p: { done: number; total: number }) => void) => () => void

  getLastSession: () => Promise<number | null>
  setLastSession: (id: number) => Promise<void>

  onUpdateDownloaded: (cb: (p: { version: string }) => void) => () => void
  restartToUpdate: () => Promise<void>
}

declare global {
  interface Window {
    api: AppApi
  }
}
