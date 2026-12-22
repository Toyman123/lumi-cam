import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FILMS, type Film } from '../film/films'
import { fitPhoto } from '../film/layout'
import { ContextLostError, type FilmRenderer } from '../film/renderer'
import { Busy, Icon } from './Icon'
import { PhotoInput } from './Home'

type Status = 'starting' | 'live' | 'blocked' | 'missing'
type Facing = 'environment' | 'user'
/** Live preview is capped so older phones stay cool and smooth. */
const FRAME_GAP = 1000 / 30

export function Camera({ renderer, film, onFilm, opening, problem, onFile, onBack }: {
  renderer: FilmRenderer; film: Film; onFilm: (film: Film) => void; opening: boolean; problem: string | null
  onFile: (file: File | undefined, film?: Film) => void; onBack: () => void
}) {
  const video = useRef<HTMLVideoElement>(null), stage = useRef<HTMLDivElement>(null), holder = useRef<HTMLDivElement>(null)
  const library = useRef<HTMLInputElement>(null), phoneCamera = useRef<HTMLInputElement>(null)
  const filmNow = useRef(film), frozen = useRef(false)
  const [facing, setFacing] = useState<Facing>('environment')
  const [status, setStatus] = useState<Status>('starting')
  const [taking, setTaking] = useState(false)
  const [restart, setRestart] = useState(0)
  filmNow.current = film

  useLayoutEffect(() => { holder.current!.prepend(renderer.canvas) }, [renderer])

  useEffect(() => {
    let stream: MediaStream | null = null, stopped = false
    const node = video.current!
    setStatus('starting')
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setStatus('missing'); return }
      try {
        const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1920 } } })
        if (stopped) { got.getTracks().forEach((t) => t.stop()); return }
        stream = got
        node.srcObject = got
        await node.play()
        if (!stopped) setStatus('live')
      } catch (error) {
        if (!stopped) setStatus((error as Error).name === 'NotAllowedError' ? 'blocked' : 'missing')
      }
    }
    void start()
    // Phones cut the camera when you switch apps. Bring it back on return.
    const back = () => {
      if (document.hidden || !stream) return
      const track = stream.getVideoTracks()[0]
      if (track.readyState === 'ended' || track.muted) setRestart((n) => n + 1)
      else node.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', back)
      stream?.getTracks().forEach((t) => t.stop())
      node.srcObject = null
    }
  }, [facing, restart])

  useEffect(() => {
    if (status !== 'live') return
    let id = 0, last = 0
    const draw = (now: number) => {
      id = requestAnimationFrame(draw)
      const v = video.current!, box = stage.current!
      if (now - last < FRAME_GAP - 4 || frozen.current || document.hidden || v.readyState < 2 || !v.videoWidth) return
      last = now
      const scale = Math.min(box.clientWidth / v.videoWidth, box.clientHeight / v.videoHeight), ratio = Math.min(devicePixelRatio, 2)
      const size = fitPhoto(v.videoWidth, v.videoHeight, 'none', box.clientWidth * ratio, box.clientHeight * ratio)
      renderer.canvas.style.width = `${v.videoWidth * scale}px`
      renderer.canvas.style.height = `${v.videoHeight * scale}px`
      try {
        renderer.setFrame(v)
        renderer.preview({ film: filmNow.current, steps: filmNow.current.steps, frame: 'none', date: null }, size.width, size.height, false)
      } catch (error) { if (!(error instanceof ContextLostError)) throw error }
    }
    id = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(id)
  }, [status, renderer])

  // If the shot couldn't be opened, carry on with the live view.
  useEffect(() => { if (problem) { frozen.current = false; setTaking(false) } }, [problem])

  const take = useCallback(async () => {
    const v = video.current!
    if (frozen.current || !v.videoWidth) return
    frozen.current = true; setTaking(true)
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth; canvas.height = v.videoHeight
    canvas.getContext('2d')!.drawImage(v, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.97))
    canvas.width = canvas.height = 0
    if (!blob) { frozen.current = false; setTaking(false); return }
    const now = new Date(), two = (n: number) => String(n).padStart(2, '0')
    const name = `lumi-${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.jpg`
    onFile(new File([blob], name, { type: 'image/jpeg' }), filmNow.current)
  }, [onFile])

  const off = status === 'blocked' || status === 'missing'
  return (
    <main className="editor camera">
      <section className="view">
        <header className="bar">
          <button className="btn plain" onClick={onBack} aria-label="Home"><Icon name="back" /></button>
          <span role="status">{status === 'starting' ? 'Starting camera' : status === 'live' ? `${film.id} ${film.name}` : ''}</span>
        </header>
        <div className="stage" ref={stage}>
          <div ref={holder} className={`finder${facing === 'user' ? ' mirror' : ''}${taking ? ' taken' : ''}`} hidden={status !== 'live'} />
          {off && (
            <div className="camera-off">
              <p>{status === 'blocked'
                ? "Lumi Cam isn't allowed to use the camera. Turn on camera access for this site in your browser's settings, or use your phone's own camera."
                : "The live camera isn't available in this browser. You can still use your phone's own camera."}</p>
              <button className="btn solid" onClick={() => phoneCamera.current!.click()}><Icon name="camera" />Open phone camera</button>
              {status === 'blocked' && <button className="btn" onClick={() => setRestart((n) => n + 1)}>Try again</button>}
            </div>
          )}
        </div>
        <p className="notice" role="alert">{problem}</p>
        <video ref={video} className="feed" playsInline muted autoPlay aria-hidden="true" />
      </section>
      <div className="controls">
        <div className="film-keys" role="group" aria-label="Film">
          {FILMS.map((f) => <button key={f.id} className="tab" aria-pressed={f === film} onClick={() => onFilm(f)}><b>{f.id}</b>{f.name}</button>)}
        </div>
        <div className="shoot">
          <button className="btn tool" disabled={opening} onClick={() => library.current!.click()}><Icon name="photo" />Photos</button>
          <button className="shutter" aria-label="Take photo" disabled={status !== 'live' || taking || opening} onClick={take}>{(taking || opening) && <Busy />}</button>
          <button className="btn tool" disabled={status !== 'live' || taking || opening} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}><Icon name="flip" />Flip</button>
        </div>
      </div>
      <PhotoInput input={library} onFile={(f) => onFile(f, film)} />
      <PhotoInput input={phoneCamera} camera onFile={(f) => onFile(f, film)} testId="phone-camera" />
    </main>
  )
}
