export interface Photo {
  file: Blob
  name: string
  /** Size of the original, after rotation. */
  width: number
  height: number
  /** Working copy used for the preview, thumbnails and glow. */
  working: ImageBitmap
  /** True for formats that can't be see-through, where an empty pixel means the device ran out of room. */
  solid: boolean
  /** ISO date the photo was taken, when the file says. */
  taken: string | null
}
export type LoadProblem = 'type' | 'heic' | 'damaged'
export class LoadError extends Error { constructor(readonly problem: LoadProblem) { super(problem) } }

export const WORKING_SIZE = 2048
const upright: ImageBitmapOptions = { imageOrientation: 'from-image', premultiplyAlpha: 'none' }

export async function isHeic(file: Blob) {
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer())
  const text = String.fromCharCode(...head)
  return text.slice(4, 8) === 'ftyp' && /heic|heix|hevc|heim|heis|mif1|msf1/.test(text.slice(8))
}

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

async function dateTaken(file: Blob) {
  try {
    const { parse } = await import('exifr')
    const tags = await parse(file, { pick: ['DateTimeOriginal', 'CreateDate'], gps: false })
    const date: unknown = tags?.DateTimeOriginal ?? tags?.CreateDate
    return date instanceof Date && !Number.isNaN(+date) && date.getFullYear() > 1900 ? isoDate(date) : null
  } catch { return null }
}

export function scaleTo(width: number, height: number, longest: number) {
  const s = Math.min(1, longest / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)) }
}

export async function resized(source: Blob | ImageBitmap, width: number, height: number) {
  return createImageBitmap(source, { ...(source instanceof Blob ? upright : { premultiplyAlpha: 'none' }), resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
}

export const decode = (file: Blob) => createImageBitmap(file, upright)

export async function loadPhoto(input: File): Promise<Photo> {
  const heic = await isHeic(input)
  if (!heic && input.type && !input.type.startsWith('image/')) throw new LoadError('type')
  const taken = await dateTaken(input)
  let file: Blob = input, full: ImageBitmap
  try { full = await decode(input) } catch {
    if (!heic) throw new LoadError('damaged')
    try {
      const { heicTo } = await import('heic-to/csp')
      // Kept as a near-lossless JPEG so the export can reopen it at full size.
      file = await heicTo({ blob: input, type: 'image/jpeg', quality: 0.98 }) as Blob
      full = await decode(file)
    } catch { throw new LoadError('heic') }
  }
  const { width, height } = full
  const size = scaleTo(width, height, WORKING_SIZE)
  const working = size.width === width ? full : await resized(full, size.width, size.height)
  if (working !== full) full.close()
  return { file, name: input.name.replace(/\.[^.]+$/, '') || 'photo', width, height, working, taken, solid: heic || input.type === 'image/jpeg' }
}
