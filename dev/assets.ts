// Makes the home photo and app icons. Run with: node dev/assets.mjs
import { FILMS } from '../src/film/films'
import { FilmRenderer } from '../src/film/renderer'
const film = FILMS[1], renderer = new FilmRenderer()
const encode = (c: HTMLCanvasElement, type: string, q?: number) => c.toDataURL(type, q)
const out: Record<string, string> = {}
const source = await createImageBitmap(await (await fetch('../test-photos/rooftop.jpg')).blob())
for (const [name, x, y, w, h, W, H] of [['home-tall', 1720, 0, 2250, 3465, 1170, 1802], ['home-wide', 0, 0, 5197, 3465, 2400, 1600]] as const) {
  const part = await createImageBitmap(source, x, y, w, h, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' })
  renderer.setPhoto(part)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  c.getContext('2d')!.putImageData(renderer.thumbnail({ ...film, steps: { ...film.steps, grain: 1 } }, W, H), 0, 0)
  out[`src/assets/${name}.webp`] = encode(c, 'image/webp', 0.8)
}
const car = await createImageBitmap(await (await fetch('../test-photos/car.jpg')).blob(), { resizeWidth: 900, resizeHeight: 1350, resizeQuality: 'high' })
renderer.setPhoto(car)
for (const f of FILMS) {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1350
  c.getContext('2d')!.putImageData(renderer.thumbnail(f, 900, 1350), 0, 0)
  out[`src/assets/film-${f.id.toLowerCase()}.webp`] = encode(c, 'image/webp', 0.8)
}
await document.fonts.load('100px Y', 'L')
for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]] as const) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#0c1410'; g.fillRect(0, 0, size, size)
  g.fillStyle = '#f0e8d3'; g.font = `${size * 0.72}px Y`
  const m = g.measureText('L'), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  g.fillText('L', (size - w) / 2 + m.actualBoundingBoxLeft, (size - h) / 2 + m.actualBoundingBoxAscent)
  out[`public/${name}.png`] = encode(c, 'image/png')
}
Object.assign(window, { out }); document.title = 'ready'
