import { useCallback, useEffect, useRef, useState } from 'react'
import { FILMS, type Film } from '../film/films'
import { ContextLostError, FilmRenderer } from '../film/renderer'
import { LoadError, loadPhoto, type LoadProblem, type Photo } from '../photo/load'
import { Camera } from './Camera'
import { Editor } from './Editor'
import { Home } from './Home'

type Screen = 'home' | 'camera' | 'editor'
const PROBLEMS: Record<LoadProblem, string> = {
  type: "That file isn't a photo. Choose a JPEG, PNG or HEIC.",
  heic: "This browser couldn't open that HEIC photo. Save it as a JPEG and try again.",
  damaged: "That photo couldn't be opened. It may be damaged or too large for this device. Try another one.",
}
const NO_GRAPHICS = "This browser can't run the film effects. Update it, or open Lumi Cam in Safari or Chrome."

export function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [film, setFilm] = useState<Film>(FILMS[0])
  const [opening, setOpening] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const renderer = useRef<FilmRenderer | null>(null)
  const current = useRef<Photo | null>(null)
  const busy = useRef(false)

  const prepare = () => {
    try { renderer.current ??= new FilmRenderer(); return true } catch { setProblem(NO_GRAPHICS); return false }
  }
  // Every screen is a step in the browser's history, so swiping back works: editor, camera, home.
  const go = (next: Screen) => {
    if (history.state?.screen !== next) history.pushState({ screen: next }, '')
    setScreen(next)
  }

  const open = useCallback(async (file: File | null | undefined, startFilm: Film = FILMS[0]) => {
    if (!file || busy.current) return
    busy.current = true
    setProblem(null); setOpening(true)
    try {
      if (!prepare()) return
      const next = await loadPhoto(file)
      // If the graphics context is lost right now, the renderer loads the photo again once it's back.
      try { renderer.current!.setPhoto(next.working) } catch (error) { if (!(error instanceof ContextLostError)) throw error }
      current.current?.working.close()
      current.current = next
      setPhoto(next); setFilm(startFilm); go('editor')
    } catch (error) {
      setProblem(PROBLEMS[error instanceof LoadError ? error.problem : 'damaged'])
    } finally { busy.current = false; setOpening(false) }
  }, [])

  useEffect(() => {
    if (history.state?.screen) history.replaceState(null, '')
    const moved = () => {
      const to: Screen = history.state?.screen ?? 'home'
      setProblem(null)
      setScreen(to === 'editor' && !current.current ? 'home' : to === 'camera' && !prepare() ? 'home' : to)
    }
    addEventListener('popstate', moved)
    return () => removeEventListener('popstate', moved)
  }, [])

  if (screen === 'editor' && photo) {
    return <Editor key={serial(photo)} photo={photo} renderer={renderer.current!} startFilm={film} problem={problem} onBack={() => history.back()} />
  }
  if (screen === 'camera') {
    return <Camera renderer={renderer.current!} film={film} onFilm={setFilm} opening={opening} problem={problem} onFile={open} onBack={() => history.back()} />
  }
  return <Home opening={opening} problem={problem} onFile={open} onCamera={() => { setProblem(null); if (prepare()) go('camera') }} />
}

/** A stable key for each opened photo, so every photo starts with fresh edits. */
const serials = new WeakMap<Photo, number>()
let last = 0
function serial(photo: Photo) {
  if (!serials.has(photo)) serials.set(photo, ++last)
  return serials.get(photo)!
}
