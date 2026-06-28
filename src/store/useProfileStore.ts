import { create } from 'zustand'
import type { ProfileRecord } from '@/types/profile'

type AiOptionKey = 'cropping' | 'straightening' | 'masking'

interface ProfileState {
  profiles: ProfileRecord[]
  activeProfileId: number | null
  // Session-wide AI assist preferences applied alongside a profile.
  aiOptions: Record<AiOptionKey, boolean>
  setProfiles: (p: ProfileRecord[]) => void
  setActive: (id: number | null) => void
  setAiOption: (key: AiOptionKey, value: boolean) => void
  refresh: () => Promise<void>
}

export const useProfileStore = create<ProfileState>((set) => ({
  profiles: [],
  activeProfileId: null,
  aiOptions: { cropping: true, straightening: true, masking: false },
  setProfiles: (profiles) => set({ profiles }),
  setActive: (activeProfileId) => set({ activeProfileId }),
  setAiOption: (key, value) =>
    set((s) => ({ aiOptions: { ...s.aiOptions, [key]: value } })),
  refresh: async () => {
    const profiles = await window.api.getProfiles()
    set({ profiles })
  },
}))
