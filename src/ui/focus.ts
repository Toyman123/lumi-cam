import type { Photo } from '../photo/load'

/**
 * Picks what the film thumbnails zoom in on: skin-colored areas, favoring the
 * middle of the photo. Falls back to the middle when there are none.
 * Returns percentages from the top left.
 */
export function findFocus(photo: Photo): { x: number; y: number } {
  const s = 64 / Math.max(photo.width, photo.height)
  const w = Math.max(1, Math.round(photo.width * s)), h = Math.max(1, Math.round(photo.height * s))
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const c = canvas.getContext('2d', { willReadFrequently: true })
  if (!c) return { x: 50, y: 45 }
  c.drawImage(photo.working, 0, 0, w, h)
  return focusOf(c.getImageData(0, 0, w, h).data, w, h)
}

export function focusOf(data: Uint8ClampedArray, w: number, h: number) {
  let sum = 0, sx = 0, sy = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2]
    const cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b
    if (r < 50 || cb < 80 || cb > 125 || cr < 136 || cr > 172) continue
    const dx = (x + 0.5) / w - 0.5, dy = (y + 0.5) / h - 0.42
    const weight = Math.exp(-(dx * dx + dy * dy) / 0.06)
    sum += weight; sx += weight * (x + 0.5); sy += weight * (y + 0.5)
  }
  if (sum < w * h * 0.004) return { x: 50, y: 45 }
  return { x: (sx / sum / w) * 100, y: (sy / sum / h) * 100 }
}

/** The part of a picture left after zooming in on a focus point, kept inside the edges. */
export function cropAround(focus: { x: number; y: number }, width: number, height: number, zoom: number) {
  const w = Math.max(1, Math.round(width / zoom)), h = Math.max(1, Math.round(height / zoom))
  const start = (percent: number, size: number, part: number) => Math.round(Math.min(size - part, Math.max(0, (percent / 100) * size - part / 2)))
  return { x: start(focus.x, width, w), y: start(focus.y, height, h), width: w, height: h }
}
