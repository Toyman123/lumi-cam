import { useRef } from 'react'
import tall from '../assets/home-tall.webp'
import wide from '../assets/home-wide.webp'
import { Busy, Icon } from './Icon'

export function Home({ opening, problem, onFile, onCamera }: { opening: boolean; problem: string | null; onFile: (file: File | undefined) => void; onCamera: () => void }) {
  const library = useRef<HTMLInputElement>(null)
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
        <button className="btn solid" disabled={opening} onClick={onCamera}><Icon name="camera" />Take photo</button>
        <button className="btn" disabled={opening} aria-busy={opening} onClick={() => library.current!.click()}>
          {opening ? <><Busy />Opening</> : <><Icon name="photo" />Choose photo</>}
        </button>
        <p>Your photos stay on this device.</p>
        <PhotoInput input={library} onFile={onFile} testId="library" />
      </div>
    </main>
  )
}

export function PhotoInput({ input, onFile, camera, testId }: { input: React.RefObject<HTMLInputElement | null>; onFile: (file: File | undefined) => void; camera?: boolean; testId?: string }) {
  return (
    <input
      ref={input} type="file" hidden data-testid={testId} accept={camera ? 'image/*' : 'image/*,.heic,.heif'} capture={camera ? 'environment' : undefined}
      onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; onFile(file) }}
    />
  )
}
