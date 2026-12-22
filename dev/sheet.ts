import { FILMS } from '../src/film/films'
import { FilmRenderer } from '../src/film/renderer'
import { loadPhoto } from '../src/photo/load'
const q = new URLSearchParams(location.search)
const names = (q.get('p') ?? 'car,rooftop,flash-a,concert').split(','), H = Number(q.get('h') ?? 300)
const table = document.getElementById('t')!, renderer = new FilmRenderer()
const cell = (row: HTMLElement, image: ImageData) => { const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; c.style.height = H + 'px'; c.getContext('2d')!.putImageData(image, 0, 0); row.appendChild(document.createElement('td')).appendChild(c) }
table.innerHTML = '<tr><th>Original</th>' + FILMS.map((f) => `<th>${f.id} ${f.name}</th>`).join('') + '</tr>'
for (const name of names) {
  const blob = await (await fetch(`../test-photos/${name}.jpg`)).blob()
  const photo = await loadPhoto(new File([blob], name + '.jpg', { type: 'image/jpeg' }))
  renderer.setPhoto(photo.working)
  const h = H * 2, w = Math.round(h * photo.width / photo.height), row = table.insertRow()
  const c = new OffscreenCanvas(w, h).getContext('2d')!; c.drawImage(photo.working, 0, 0, w, h); cell(row, c.getImageData(0, 0, w, h))
  for (const film of FILMS) cell(row, renderer.thumbnail(film, w, h))
}
document.title = 'ready'
