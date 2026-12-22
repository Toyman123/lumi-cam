import { layoutFor } from '../film/layout'
import type { FilmRenderer, Look, Region } from '../film/renderer'
import type { FromWorker, ToWorker } from './jpeg.worker'
import { decode, resized, type Photo } from './load'

export interface Saved { file: File; width: number; height: number; /** True when the device could not manage the original size. */ reduced: boolean }
export class CancelledError extends Error {}

const TILE = 2048, STRIP = 512, EDGE = 2
/** Sizes to fall back to, in pixels, when the original is too much for the device. */
const FALLBACKS = [24e6, 16e6, 12e6, 8e6, 4e6]
class TooLargeError extends Error {}

export function sizesToTry(width: number, height: number) {
  const area = width * height
  const sizes = [{ width, height }]
  for (const limit of FALLBACKS) if (limit < area * 0.95) {
    const s = Math.sqrt(limit / area)
    sizes.push({ width: Math.round(width * s), height: Math.round(height * s) })
  }
  return sizes
}

export async function exportPhoto(renderer: FilmRenderer, photo: Photo, look: Look, signal: AbortSignal): Promise<Saved> {
  for (const size of sizesToTry(photo.width, photo.height)) {
    try {
      const blob = await attempt(renderer, photo, look, size, signal)
      const out = layoutFor(size.width, size.height, look.frame)
      const file = new File([blob], `${photo.name}-${look.film.id}.jpg`, { type: 'image/jpeg' })
      return { file, width: out.width, height: out.height, reduced: size.width !== photo.width }
    } catch (error) {
      if (!(error instanceof TooLargeError)) throw error
    }
  }
  throw new Error('The photo could not be saved at any size')
}

async function attempt(renderer: FilmRenderer, photo: Photo, look: Look, size: { width: number; height: number }, signal: AbortSignal) {
  const check = () => { if (signal.aborted) throw new CancelledError() }
  const { width, height } = size, out = layoutFor(width, height, look.frame)
  let full: ImageBitmap
  try { full = width === photo.width ? await decode(photo.file) : await resized(photo.file, width, height) } catch { throw new TooLargeError() }
  const worker = new Worker(new URL('./jpeg.worker.ts', import.meta.url), { type: 'module' })
  try {
    check()
    if (full.width !== width || full.height !== height) throw new TooLargeError()
    const inbox: FromWorker[] = []; let wake: (() => void) | null = null, broken = false
    worker.onmessage = (e: MessageEvent<FromWorker>) => { inbox.push(e.data); wake?.() }
    worker.onerror = () => { broken = true; wake?.() }
    const next = async () => { while (!inbox.length) { if (broken) throw new TooLargeError(); await new Promise<void>((r) => { wake = r }) } return inbox.shift()! }
    const send = (m: ToWorker, transfer: Transferable[] = []) => worker.postMessage(m, transfer)
    send({ type: 'start', width: out.width, height: out.height })

    let spare: Uint8Array[]
    try { spare = [0, 1].map(() => new Uint8Array(out.width * STRIP * 4)) } catch { throw new TooLargeError() }
    for (let y = 0; y < out.height; y += STRIP) {
      const rows = Math.min(STRIP, out.height - y)
      const pixels: Uint8Array = spare.pop() ?? (await next() as { pixels: Uint8Array }).pixels
      check()
      for (let x = 0; x < out.width; x += TILE) {
        const tile: Region = { x, y, width: Math.min(TILE, out.width - x), height: rows }
        const region = overlap(tile, out)
        if (!region) { renderer.read(look, width, height, tile, pixels, out.width, x); continue }
        let part: ImageBitmap
        try { part = await createImageBitmap(full, region.x, region.y, region.width, region.height, { premultiplyAlpha: 'none' }) } catch { throw new TooLargeError() }
        check()
        const texture = renderer.uploadPart(part, photo.solid)
        part.close()
        if (!texture) throw new TooLargeError()
        try { renderer.read(look, width, height, tile, pixels, out.width, x, { texture, region }) } finally { renderer.release(texture) }
      }
      send({ type: 'strip', pixels, rows }, [pixels.buffer])
    }
    send({ type: 'finish' })
    for (;;) { const m = await next(); check(); if (m.type === 'done') return m.blob }
  } finally { full.close(); worker.terminate() }
}

/** The part of the photo a tile needs, with a small margin so tile edges stay seamless. */
function overlap(tile: Region, out: ReturnType<typeof layoutFor>): Region | null {
  const x0 = Math.max(0, tile.x - out.x - EDGE), y0 = Math.max(0, tile.y - out.y - EDGE)
  const x1 = Math.min(out.photoWidth, tile.x + tile.width - out.x + EDGE), y1 = Math.min(out.photoHeight, tile.y + tile.height - out.y + EDGE)
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null
}
