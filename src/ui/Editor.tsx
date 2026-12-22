import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EFFECTS, FILMS, type Effect, type Film, type Step, type Steps } from '../film/films'
import { fitPhoto, layoutFor, type Frame } from '../film/layout'
import { ContextLostError, type FilmRenderer, type Look } from '../film/renderer'
import { formatStamp } from '../film/stamp'
import { isoDate, type Photo } from '../photo/load'
import { cropAround, findFocus } from './focus'
import { isApplePhone, SIDE, useMedia } from './hooks'
import { Busy, Icon } from './Icon'
import { useExport } from './useExport'

type Tool = 'adjust' | 'date' | 'frame'
const STEPS: readonly Step[] = [0, 1, 2, 3, 4, 5]
const FRAMES: readonly { id: Frame; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'instant', name: 'Instant' }, { id: 'thin', name: 'Thin' }]
const TOOLS: readonly { id: Tool; name: string }[] = [{ id: 'adjust', name: 'Adjust' }, { id: 'date', name: 'Date' }, { id: 'frame', name: 'Frame' }]

export function Editor({ photo, renderer, startFilm, problem, onBack }: { photo: Photo; startFilm: Film; renderer: FilmRenderer; problem: string | null; onBack: () => void }) {
  const [film, setFilm] = useState<Film>(startFilm)
  const [edits, setEdits] = useState<Record<string, Steps>>({})
  const [dateOn, setDateOn] = useState(false)
  const [date, setDate] = useState(() => photo.taken ?? isoDate(new Date()))
  const [frame, setFrame] = useState<Frame>('none')
  const [tool, setTool] = useState<Tool | null>(null)
  const [effect, setEffect] = useState<Effect>('grain')
  const [original, setOriginal] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [version, setVersion] = useState(0)
  const [lost, setLost] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const side = useMedia(SIDE)

  const steps = edits[film.id] ?? film.steps
  const look = useMemo<Look>(() => ({ film, steps, frame, date: dateOn ? date : null }), [film, steps, frame, dateOn, date])
  const ready = useExport(renderer, photo, look, version, attempt)

  useEffect(() => { setMessage(null); setSaved(false) }, [look])
  useEffect(() => {
    renderer.onLost = () => setLost(true)
    renderer.onRestored = () => { setLost(false); setVersion((v) => v + 1) }
    if (!renderer.ready) setLost(true)
    return () => { renderer.onLost = renderer.onRestored = undefined }
  }, [renderer])

  const setStep = (id: Effect, step: Step) => setEdits((all) => ({ ...all, [film.id]: { ...steps, [id]: step } }))

  const save = async () => {
    if (ready.state === 'failed') { setAttempt((n) => n + 1); return }
    if (ready.state !== 'ready') return
    const { file } = ready.saved
    if (isApplePhone && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); setMessage(null) } catch (error) {
        setMessage((error as Error).name === 'AbortError' ? 'To keep your photo, tap Save, then choose "Save Image".' : "The share menu didn't open. Tap Save again.")
      }
      return
    }
    const url = URL.createObjectURL(file), link = document.createElement('a')
    link.href = url; link.download = file.name
    document.body.append(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setSaved(true)
  }

  const reduced = ready.state === 'ready' && ready.saved.reduced ? `This device can't save the original size. It will save at ${ready.saved.width} × ${ready.saved.height}.` : null
  const notice = problem
    ?? (lost ? 'The photo preview paused. If it doesn\'t come back in a moment, reload the page.' : null)
    ?? (ready.state === 'failed' ? "Your photo couldn't be prepared. Tap Save to try again." : null)
    ?? message ?? reduced

  const shape = photo.width > photo.height * 1.1 ? 'wide' : photo.height > photo.width * 1.1 ? 'tall' : 'square'
  const saveButton = (
    <button className={side ? 'btn solid' : 'btn solid tool'} disabled={ready.state === 'preparing'} aria-busy={ready.state === 'preparing'} onClick={save}>
      {ready.state === 'preparing' ? <Busy /> : <Icon name="save" />}{side ? 'Save photo' : 'Save'}
    </button>
  )
  const films = <Films photo={photo} renderer={renderer} version={version} selected={film} onSelect={setFilm} />
  const datePicker = <DatePicker on={dateOn} date={date} onToggle={setDateOn} onDate={(d) => { setDate(d); setDateOn(true) }} />
  const framePicker = <Choices label="Frame" options={FRAMES.map((f) => ({ value: f.id, name: f.name }))} value={frame} onChange={setFrame} />

  return (
    <main className={`editor ${shape}`}>
      <section className="view">
        <header className="bar">
          <button className="btn plain" onClick={onBack} aria-label="New photo"><Icon name="back" />{side && 'New photo'}</button>
          <span role="status">{original ? 'Original' : saved ? 'Saved to your downloads' : 'Hold photo to see original'}</span>
        </header>
        <Stage photo={photo} renderer={renderer} look={look} version={version} original={original} onOriginal={setOriginal} />
        <p className="notice" role="status">{notice}</p>
      </section>

      {side ? (
        <aside className="panel">
          {films}
          <div className="rows">
            {EFFECTS.map((e) => <div className="row" key={e.id}><span>{e.name}</span><StepPicker label={e.name} value={steps[e.id]} onChange={(s) => setStep(e.id, s)} /></div>)}
          </div>
          <div className="rows">
            <div className="row"><span>Date</span>{datePicker}</div>
            <div className="row"><span>Frame</span>{framePicker}</div>
          </div>
          <div className="save">{saveButton}<p>{ready.state === 'ready' ? `${ready.saved.width} × ${ready.saved.height} JPEG` : ready.state === 'preparing' ? 'Preparing your photo' : 'Not ready'}</p></div>
        </aside>
      ) : (
        <div className="controls">
          <div className="tray">
            {tool === null && films}
            {tool === 'adjust' && <>
              <div className="tabs" role="group" aria-label="Effect">
                {EFFECTS.map((e) => <button key={e.id} className="tab" aria-pressed={effect === e.id} onClick={() => setEffect(e.id)}>{e.short}<b>{steps[e.id] || 'Off'}</b></button>)}
              </div>
              <StepPicker label={EFFECTS.find((e) => e.id === effect)!.name} value={steps[effect]} onChange={(s) => setStep(effect, s)} />
            </>}
            {tool === 'date' && <><p className="hint">Tap the date to change it.</p>{datePicker}</>}
            {tool === 'frame' && <><p className="hint">Nothing gets cropped.</p>{framePicker}</>}
          </div>
          <div className="tools">
            {TOOLS.map((t) => (
              <button key={t.id} className="btn tool" aria-expanded={tool === t.id} onClick={() => setTool(tool === t.id ? null : t.id)}>
                <Icon name={tool === t.id ? 'check' : t.id} />{tool === t.id ? 'Done' : t.name}
              </button>
            ))}
            {saveButton}
          </div>
        </div>
      )}
    </main>
  )
}

function Stage({ photo, renderer, look, version, original, onOriginal }: { photo: Photo; renderer: FilmRenderer; look: Look; version: number; original: boolean; onOriginal: (on: boolean) => void }) {
  const stage = useRef<HTMLDivElement>(null), holder = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0, ratio: 1 })

  useLayoutEffect(() => {
    const node = stage.current!
    const measure = () => {
      const style = getComputedStyle(node)
      const width = node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const height = node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      setBox((b) => (b.width === width && b.height === height && b.ratio === devicePixelRatio ? b : { width, height, ratio: devicePixelRatio }))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node); measure()
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => { holder.current!.prepend(renderer.canvas) }, [renderer])

  useLayoutEffect(() => {
    if (box.width <= 0 || box.height <= 0) return
    const full = layoutFor(photo.width, photo.height, look.frame)
    const scale = Math.min(box.width / full.width, box.height / full.height)
    renderer.canvas.style.width = `${full.width * scale}px`
    renderer.canvas.style.height = `${full.height * scale}px`
    const size = fitPhoto(photo.width, photo.height, look.frame, box.width * box.ratio, box.height * box.ratio)
    try { renderer.preview(look, size.width, size.height, original) } catch (error) { if (!(error instanceof ContextLostError)) throw error }
  }, [photo, renderer, look, version, original, box])

  const show = () => onOriginal(true), hide = () => onOriginal(false)
  const isHoldKey = (e: React.KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  return (
    <div className="stage" ref={stage}>
      <div
        ref={holder} className="photo" role="button" tabIndex={0} aria-label="Your photo. Hold to see the original." aria-pressed={original}
        onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); show() } }}
        onPointerUp={hide} onPointerCancel={hide} onLostPointerCapture={hide} onBlur={hide}
        onKeyDown={(e) => { if (isHoldKey(e)) { e.preventDefault(); show() } }} onKeyUp={(e) => { if (isHoldKey(e)) hide() }}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  )
}

function Films({ photo, renderer, version, selected, onSelect }: { photo: Photo; renderer: FilmRenderer; version: number; selected: Film; onSelect: (film: Film) => void }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const focus = useMemo(() => findFocus(photo), [photo])
  useLayoutEffect(() => {
    // Big enough that a zoomed-in crop stays sharp on a phone screen.
    const s = Math.min(1, 640 / Math.min(photo.width, photo.height), 1600 / Math.max(photo.width, photo.height))
    const width = Math.max(1, Math.round(photo.width * s)), height = Math.max(1, Math.round(photo.height * s))
    const crop = cropAround(focus, width, height, 1.6)
    try {
      FILMS.forEach((film, i) => {
        const canvas = canvases.current[i]!
        canvas.width = crop.width; canvas.height = crop.height
        canvas.getContext('2d')!.putImageData(renderer.thumbnail(film, width, height), -crop.x, -crop.y)
      })
    } catch (error) { if (!(error instanceof ContextLostError)) throw error }
  }, [photo, focus, renderer, version])
  const at = `${focus.x}% ${focus.y}%`
  return (
    <div className="films" role="group" aria-label="Film">
      {FILMS.map((film, i) => (
        <button key={film.id} className="film" aria-pressed={film === selected} onClick={() => onSelect(film)}>
          <span className="thumb"><canvas ref={(node) => { canvases.current[i] = node }} style={{ objectPosition: at }} /></span>
          <b>{film.id}</b>{film.name}
        </button>
      ))}
    </div>
  )
}

function Choices<T extends string | number>({ label, options, value, onChange }: { label: string; options: readonly { value: T; name: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="steps" role="group" aria-label={label}>
      {options.map((o) => <button key={o.value} className="btn key" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.name}</button>)}
    </div>
  )
}

const STEP_OPTIONS = STEPS.map((s) => ({ value: s, name: s === 0 ? 'Off' : String(s) }))
const StepPicker = ({ label, value, onChange }: { label: string; value: Step; onChange: (step: Step) => void }) =>
  <Choices label={label} options={STEP_OPTIONS} value={value} onChange={onChange} />

function DatePicker({ on, date, onToggle, onDate }: { on: boolean; date: string; onToggle: (on: boolean) => void; onDate: (date: string) => void }) {
  return (
    <div className="steps" role="group" aria-label="Date stamp">
      <button className="btn key" aria-pressed={!on} onClick={() => onToggle(false)}>Off</button>
      <button className="btn key" aria-pressed={on} onClick={() => onToggle(true)}>On</button>
      <label className="btn date">
        <span aria-hidden="true">{formatStamp(date)}</span>
        <input
          type="date" aria-label="Date on the photo" defaultValue={date} min="1900-01-01" max="2099-12-31"
          onChange={(e) => { if (/^(19|20)\d\d-\d\d-\d\d$/.test(e.target.value)) onDate(e.target.value) }}
          onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* The browser opens its own picker. */ } }}
        />
      </label>
    </div>
  )
}
