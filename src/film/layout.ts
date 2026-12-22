export type Frame = 'none' | 'instant' | 'thin'
export interface Layout { width: number; height: number; x: number; y: number; photoWidth: number; photoHeight: number }

/** Borders are sized from the photo's short side, so they look the same at any resolution. Nothing is cropped. */
export function layoutFor(photoWidth: number, photoHeight: number, frame: Frame): Layout {
  const short = Math.min(photoWidth, photoHeight)
  const side = frame === 'instant' ? Math.round(short * 0.055) : frame === 'thin' ? Math.round(short * 0.028) : 0
  const bottom = frame === 'instant' ? Math.round(short * 0.2) : side
  return { width: photoWidth + side * 2, height: photoHeight + side + bottom, x: side, y: side, photoWidth, photoHeight }
}

/** Largest photo size whose framed output fits inside a box. */
export function fitPhoto(photoWidth: number, photoHeight: number, frame: Frame, maxWidth: number, maxHeight: number) {
  const full = layoutFor(photoWidth, photoHeight, frame)
  const scale = Math.min(maxWidth / full.width, maxHeight / full.height, 1)
  return { width: Math.max(1, Math.floor(photoWidth * scale)), height: Math.max(1, Math.floor(photoHeight * scale)) }
}
