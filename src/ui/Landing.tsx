import { useState } from 'react'
import lm1 from '../assets/film-lm1.webp'
import lm2 from '../assets/film-lm2.webp'
import lm3 from '../assets/film-lm3.webp'
import lm4 from '../assets/film-lm4.webp'
import lm5 from '../assets/film-lm5.webp'
import wide from '../assets/home-wide.webp'
import qr from '../assets/qr.svg'
import { FILMS } from '../film/films'

const PICTURES: Record<string, string> = { LM1: lm1, LM2: lm2, LM3: lm3, LM4: lm4, LM5: lm5 }
const LOOKS: Record<string, string> = {
  LM1: 'Clean and slightly warm, like a good everyday roll.',
  LM2: 'Soft, creamy and glowing. Made for sunsets.',
  LM3: 'Punchy color, green shadows, a bright flash look and heavy grain.',
  LM4: 'Teal shadows and warm highlights, like a movie still.',
  LM5: 'Grainy, high-contrast black and white.',
}

/** What computers see. The app itself runs on phones. */
export function Landing() {
  const [film, setFilm] = useState(FILMS[2])
  return (
    <main className="landing">
      <section className="intro">
        <div className="home-photo"><img src={wide} alt="A skateboarder on a rooftop at sunset, in the LM2 Golden film" /><h1 className="logo">Lumi</h1></div>
        <div className="pitch">
          <h2>Your photos, on vintage film.</h2>
          <p>Shoot through a film camera on your phone, or give photos you already have the same look in one tap.</p>
          <div className="get">
            <h3>Download the app</h3>
            <button className="btn solid" disabled>Coming soon</button>
          </div>
          <div className="scan">
            <img src={qr} width="124" height="124" alt="QR code for lumi-cam.vercel.app" />
            <div><h3>Try it on your phone now</h3><p>Scan this with your camera, or go to <b>lumi-cam.vercel.app</b> on your phone.</p></div>
          </div>
        </div>
      </section>
      <section className="looks">
        <div className="look-photo">{FILMS.map((f) => <img key={f.id} src={PICTURES[f.id]} alt={f === film ? `A girl in a vintage car, in the ${f.id} ${f.name} film` : ''} data-on={f === film} />)}</div>
        <div className="look-text">
          <h2>Five films. Pick one.</h2>
          <div className="films" role="group" aria-label="Film">
            {FILMS.map((f) => <button key={f.id} className="film" aria-pressed={f === film} onClick={() => setFilm(f)}><span className="thumb"><img src={PICTURES[f.id]} alt="" /></span><b>{f.id}</b>{f.name}</button>)}
          </div>
          <p className="look-note" aria-live="polite">{LOOKS[film.id]}</p>
          <p>Then add grain, glow or light leaks, an orange date stamp, or an instant photo border. Your photos never leave your phone.</p>
        </div>
      </section>
    </main>
  )
}
