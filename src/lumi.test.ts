import { expect, test } from 'vitest'
import { EFFECTS, FILMS } from './film/films'
import { fitPhoto, layoutFor } from './film/layout'
import { sampleCurve } from './film/renderer'
import { formatStamp } from './film/stamp'
import { sizesToTry } from './photo/export'
import { isoDate, scaleTo } from './photo/load'
import { cropAround, focusOf } from './ui/focus'

test('frames never crop the photo', () => {
  expect(layoutFor(4000, 3000, 'none')).toMatchObject({ width: 4000, height: 3000, x: 0, y: 0 })
  for (const frame of ['instant', 'thin'] as const) {
    const out = layoutFor(4000, 3000, frame)
    expect(out).toMatchObject({ photoWidth: 4000, photoHeight: 3000 })
    expect(out.width).toBeGreaterThan(4000); expect(out.height).toBeGreaterThan(3000)
  }
  const instant = layoutFor(4000, 3000, 'instant')
  expect(instant.height - 3000 - instant.y).toBeGreaterThan(instant.y)
})
test('framed previews fit their box', () => {
  const size = fitPhoto(3000, 4000, 'instant', 390, 500), out = layoutFor(size.width, size.height, 'instant')
  expect(out.width).toBeLessThanOrEqual(391); expect(out.height).toBeLessThanOrEqual(501)
})
test('films have unique ids and valid settings', () => {
  expect(new Set(FILMS.map((f) => f.id)).size).toBe(FILMS.length)
  for (const f of FILMS) for (const c of Object.values(f.curves)) {
    let last = -1
    for (let i = 0; i <= 50; i++) { const v = sampleCurve(c, i / 50); expect(v).toBeGreaterThanOrEqual(last); last = v }
  }
  for (const e of EFFECTS) { expect(e.amounts).toHaveLength(6); expect(e.amounts[0]).toBe(0) }
})
test('date stamp and dates', () => {
  expect(formatStamp('2026-12-21')).toBe("'26 12 21")
  expect(isoDate(new Date(2005, 0, 9))).toBe('2005-01-09')
})
test('export starts at the original size and steps down', () => {
  const sizes = sizesToTry(8000, 6000)
  expect(sizes[0]).toEqual({ width: 8000, height: 6000 })
  for (let i = 1; i < sizes.length; i++) expect(sizes[i].width).toBeLessThan(sizes[i - 1].width)
  expect(sizesToTry(1000, 800)).toHaveLength(1)
})
test('small photos are not enlarged', () => expect(scaleTo(600, 400, 2048)).toEqual({ width: 600, height: 400 }))
test('thumbnails zoom in on skin tones and stay inside the photo', () => {
  const w = 40, h = 40, data = new Uint8ClampedArray(w * h * 4)
  expect(focusOf(data, w, h)).toEqual({ x: 50, y: 45 })
  for (let y = 10; y < 18; y++) for (let x = 26; x < 34; x++) data.set([224, 172, 140, 255], (y * w + x) * 4)
  const f = focusOf(data, w, h)
  expect(f.x).toBeGreaterThan(65); expect(f.y).toBeLessThan(40)
  expect(cropAround({ x: 99, y: 1 }, 100, 100, 2)).toEqual({ x: 50, y: 0, width: 50, height: 50 })
})
