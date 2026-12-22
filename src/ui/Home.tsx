import { useRef } from 'react'
import tall from '../assets/home-tall.webp'
import wide from '../assets/home-wide.webp'
import { Busy, Icon } from './Icon'
import { useMedia } from './hooks'

export function Home({ opening, problem, onFile }: { opening: boolean; problem: string | null; onFile: (file: File | undefined) => void }) {
  const library = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null)
  const touch = useMedia('(pointer: coarse)')
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; e.target.value = ''; onFile(file) }
  return (
    <main className="home">
      <div className="home-photo">
        <picture>
          <source media="(min-width: 900px), (max-height: 700px)" srcSet={wide} />
          <img src={tall} alt="" />
        </picture>
        <h1 className="logo">Lumi</h1>
      </div>
      <div className="home-actions">
        {problem && <p className="notice" role="alert">{problem}</p>}
        <button className="btn solid" disabled={opening} aria-busy={opening} onClick={() => library.current!.click()}>
          {opening ? <><Busy />Opening</> : <><Icon name="photo" />Choose photo</>}
        </button>
        {touch && <button className="btn" disabled={opening} onClick={() => camera.current!.click()}><Icon name="camera" />Take photo</button>}
        {!touch && <p>Or drop a photo anywhere here.</p>}
        <p>Your photos stay on this device.</p>
        <input ref={library} type="file" accept="image/*,.heic,.heif" hidden onChange={picked} data-testid="library" />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={picked} />
      </div>
    </main>
  )
}
