import { useSyncExternalStore } from 'react'

export function useMedia(query: string) {
  return useSyncExternalStore(
    (notify) => { const m = matchMedia(query); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify) },
    () => matchMedia(query).matches,
  )
}
/** Laptops, and phones turned sideways, get the controls beside the photo. Keep in step with style.css. */
export const SIDE = '(min-width: 900px), (orientation: landscape) and (max-height: 500px)'

/** Phones and tablets get the app. Computers get the page that introduces it. */
export const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/.test(navigator.userAgent)

/** iPhone and iPad can only save to Photos through the share sheet. iPads say they are Macs. */
export const isApplePhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
