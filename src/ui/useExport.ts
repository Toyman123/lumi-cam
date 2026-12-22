import { useEffect, useState } from 'react'
import { ContextLostError, type FilmRenderer, type Look } from '../film/renderer'
import { CancelledError, exportPhoto, type Saved } from '../photo/export'
import type { Photo } from '../photo/load'

export type Ready = { state: 'preparing' } | { state: 'ready'; saved: Saved } | { state: 'failed' }
const PREPARING: Ready = { state: 'preparing' }

/**
 * Prepares the finished file shortly after each change. Safari only opens the
 * share sheet straight from a tap, so the file has to exist before the tap.
 */
export function useExport(renderer: FilmRenderer, photo: Photo, look: Look, version: number, attempt: number): Ready {
  const [result, setResult] = useState<{ look: Look; attempt: number; ready: Ready } | null>(null)
  useEffect(() => {
    const abort = new AbortController()
    const finish = (ready: Ready) => { if (!abort.signal.aborted) setResult({ look, attempt, ready }) }
    const timer = setTimeout(() => {
      exportPhoto(renderer, photo, look, abort.signal).then(
        (saved) => finish({ state: 'ready', saved }),
        (error) => {
          // After a lost context, the restored renderer bumps `version` and this runs again.
          if (error instanceof CancelledError || error instanceof ContextLostError) return
          console.error(error)
          finish({ state: 'failed' })
        },
      )
    }, 500)
    return () => { clearTimeout(timer); abort.abort() }
  }, [renderer, photo, look, version, attempt])
  // A file made for an earlier look must never be saved.
  return result && result.look === look && result.attempt === attempt ? result.ready : PREPARING
}
