import { useCallback, useEffect, useRef, useState } from 'react'
import { ContextLostError, FilmRenderer } from '../film/renderer'
import { LoadError, loadPhoto, type LoadProblem, type Photo } from '../photo/load'
import { Editor } from './Editor'
import { Home } from './Home'

const PROBLEMS: Record<LoadProblem, string> = {
  type: "That file isn't a photo. Choose a JPEG, PNG or HEIC.",
  heic: "This browser couldn't open that HEIC photo. Save it as a JPEG and try again.",
  damaged: "That photo couldn't be opened. It may be damaged or too large for this device. Try another one.",
}

export function App() {
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [opening, setOpening] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const renderer = useRef<FilmRenderer | null>(null)
  const current = useRef<Photo | null>(null)
  const busy = useRef(false)

  const open = useCallback(async (file: File | null | undefined) => {
    if (!file || busy.current) return
    busy.current = true
    setProblem(null); setOpening(true)
    try {
      try { renderer.current ??= new FilmRenderer() } catch {
        setProblem("This browser can't run the film effects. Update it, or open Lumi Cam in Safari or Chrome.")
        return
      }
      const next = await loadPhoto(file)
      // If the graphics context is lost right now, the renderer loads the photo again once it's back.
      try { renderer.current.setPhoto(next.working) } catch (error) { if (!(error instanceof ContextLostError)) throw error }
      current.current?.working.close()
      current.current = next
      if (history.state?.editor !== true) history.pushState({ editor: true }, '')
      setPhoto(next)
    } catch (error) {
      setProblem(PROBLEMS[error instanceof LoadError ? error.problem : 'damaged'])
    } finally { busy.current = false; setOpening(false) }
  }, [])

  // Swiping back from the editor returns home instead of leaving the app.
  useEffect(() => {
    if (history.state?.editor) history.replaceState(null, '')
    const back = () => { if (!history.state?.editor) { setPhoto(null); setProblem(null) } }
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])

  useEffect(() => {
    const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const over = (e: DragEvent) => { if (hasFile(e)) { e.preventDefault(); setDragging(true) } }
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setDragging(false) }
    const drop = (e: DragEvent) => { if (!hasFile(e)) return; e.preventDefault(); setDragging(false); void open(e.dataTransfer!.files[0]) }
    addEventListener('dragover', over); addEventListener('dragleave', leave); addEventListener('drop', drop)
    return () => { removeEventListener('dragover', over); removeEventListener('dragleave', leave); removeEventListener('drop', drop) }
  }, [open])

  return (
    <>
      {photo && renderer.current
        ? <Editor key={serial(photo)} photo={photo} renderer={renderer.current} problem={problem} onBack={() => history.back()} />
        : <Home opening={opening} problem={problem} onFile={open} />}
      {dragging && <div className="dropping">Drop your photo to open it</div>}
    </>
  )
}

/** A stable key for each opened photo, so every photo starts with fresh edits. */
const serials = new WeakMap<Photo, number>()
let last = 0
function serial(photo: Photo) {
  if (!serials.has(photo)) serials.set(photo, ++last)
  return serials.get(photo)!
}
