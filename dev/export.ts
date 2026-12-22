// Saves full-size photos and compares each file with the on-screen preview.
import { FILMS, type Steps } from '../src/film/films'
import { layoutFor, type Frame } from '../src/film/layout'
import { FilmRenderer } from '../src/film/renderer'
import { exportPhoto } from '../src/photo/export'
import { loadPhoto } from '../src/photo/load'
const log = (s: string) => { document.getElementById('o')!.textContent += s + '\n'; console.info(s) }
const renderer = new FilmRenderer()
const cases: [string, number, Frame, string | null][] = [['friends', 0, 'none', null], ['car', 2, 'instant', '2026-12-21'], ['couch', 3, 'thin', '1998-07-11'], ['rooftop', 4, 'none', '2005-10-31']]
for (const [name, f, frame, date] of cases) {
  const blob = await (await fetch(`../test-photos/${name}.jpg`)).blob()
  const photo = await loadPhoto(new File([blob], name + '.jpg', { type: 'image/jpeg' }))
  renderer.setPhoto(photo.working)
  const steps: Steps = { ...FILMS[f].steps, leaks: f === 2 ? 3 : 0 }
  const look = { film: FILMS[f], steps, frame, date }
  const t = performance.now(), saved = await exportPhoto(renderer, photo, look, new AbortController().signal), ms = Math.round(performance.now() - t)
  const s = 1000 / Math.max(photo.width, photo.height), pw = Math.round(photo.width * s), ph = Math.round(photo.height * s)
  const out = layoutFor(pw, ph, frame), preview = new Uint8Array(out.width * out.height * 4)
  renderer.read(look, pw, ph, { x: 0, y: 0, width: out.width, height: out.height }, preview, out.width, 0)
  const opened = await createImageBitmap(saved.file)
  // Compare in blocks: exact grain dots differ at different sizes, but color, tone and grain strength must not.
  const small = await createImageBitmap(opened, { resizeWidth: out.width, resizeHeight: out.height, resizeQuality: 'high' })
  const c = new OffscreenCanvas(out.width, out.height).getContext('2d')!; c.drawImage(small, 0, 0)
  const file = c.getImageData(0, 0, out.width, out.height).data
  const B = 10; let worst = 0, total = 0, n = 0, sa = 0, sb = 0
  for (let y = 0; y + B <= out.height; y += B) for (let x = 0; x + B <= out.width; x += B) for (let ch = 0; ch < 3; ch++) {
    let a = 0, b = 0, aa = 0, bb = 0
    for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const p = ((y + j) * out.width + x + i) * 4 + ch; a += preview[p]; b += file[p]; aa += preview[p] ** 2; bb += file[p] ** 2 }
    const d = Math.abs(a - b) / (B * B); worst = Math.max(worst, d); total += d; n++
    sa += Math.sqrt(Math.max(0, aa / 100 - (a / 100) ** 2)); sb += Math.sqrt(Math.max(0, bb / 100 - (b / 100) ** 2))
  }
  const want = layoutFor(photo.width, photo.height, frame)
  const bytes = new Uint8Array(await saved.file.arrayBuffer()); let markers = ''
  for (let i = 2; bytes[i] === 0xff; i += 2 + (bytes[i + 2] << 8 | bytes[i + 3])) { markers += bytes[i + 1].toString(16) + ' '; if (bytes[i + 1] === 0xda) break }
  log(`${name} ${FILMS[f].id} ${frame}: ${opened.width}x${opened.height} ${opened.width === want.width && opened.height === want.height ? 'size OK' : 'SIZE WRONG'} | ${(saved.file.size / 1e6).toFixed(1)} MB in ${ms} ms | block difference avg ${(total / n).toFixed(2)}, worst ${worst.toFixed(1)} of 255 | texture preview ${(sa / n).toFixed(2)} vs file ${(sb / n).toFixed(2)} | segments ${markers}`)
  const a = document.createElement('img'); a.src = URL.createObjectURL(saved.file); a.style.height = '420px'; a.style.margin = '4px'; await a.decode(); document.body.append(a)
}
document.title = 'ready'
