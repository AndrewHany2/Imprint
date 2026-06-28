import { useEffect, useRef, useState } from 'react'
import {
  emptyAdjustment,
  NEUTRAL_TEMPERATURE,
  type EditAdjustment,
  type SliderKey,
} from '@/types/edit'
import { useImagesStore } from '@/store/useImagesStore'

// Loads the adjustment row for an image, exposes a setter that updates local
// state immediately and debounces the persistence to SQLite.
export function useEditSliders(imageId: number | null) {
  const [adj, setAdj] = useState<EditAdjustment | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Re-fetch when adjustments change underneath us (e.g. "Edit All Photos").
  const version = useImagesStore((s) => s.version)

  useEffect(() => {
    let active = true
    if (imageId == null) {
      setAdj(null)
      return
    }
    window.api.getAdjustments(imageId).then((data) => {
      if (active) setAdj(data ?? emptyAdjustment(imageId))
    })
    return () => {
      active = false
    }
  }, [imageId, version])

  const persist = (next: EditAdjustment) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      window.api.saveAdjustments(next)
    }, 250)
  }

  const set = (key: SliderKey, value: number) => {
    setAdj((prev) => {
      if (!prev) return prev
      const next = { ...prev, [key]: value }
      persist(next)
      return next
    })
  }

  const reset = (keys: SliderKey[]) => {
    setAdj((prev) => {
      if (!prev) return prev
      const next = { ...prev }
      for (const k of keys) next[k] = k === 'temperature' ? NEUTRAL_TEMPERATURE : 0
      persist(next)
      return next
    })
  }

  return { adj, set, reset }
}
