/** Draws the camera-style date as seven-segment digits, so no font has to load first. */
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
}
export const formatStamp = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `'${y.slice(2)} ${m} ${d}`
}

export interface StampMask { data: Uint8Array; width: number; height: number; /** Digit height as a share of the mask height. */ digit: number }

export function drawStamp(iso: string): StampMask {
  const H = 160, W = 84, T = 19, G = 4, PAD = 56, GAP = 24, SPACE = 58, SLANT = 0.1
  const text = formatStamp(iso)
  const advance = (ch: string) => (ch === ' ' ? SPACE : ch === "'" ? 34 : ch === '1' ? T + GAP : W + GAP)
  const width = Math.ceil([...text].reduce((n, ch) => n + advance(ch), 0) - GAP + PAD * 2 + H * SLANT)
  const height = H + PAD * 2
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.fillStyle = '#fff'
  c.setTransform(1, 0, -SLANT, 1, PAD + H * SLANT, PAD)
  const h = T / 2, mid = H / 2
  const poly = (pts: number[][]) => { c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill() }
  const across = (x: number, y: number) => poly([[x + h + G, y], [x + T + G - 2, y - h], [x + W - T - G + 2, y - h], [x + W - h - G, y], [x + W - T - G + 2, y + h], [x + T + G - 2, y + h]])
  const down = (x: number, a: number, b: number) => poly([[x, a + G + h], [x - h, a + G + T - 1], [x - h, b - G - T + 1], [x, b - G - h], [x + h, b - G - T + 1], [x + h, a + G + T - 1]])
  let x = 0
  for (const ch of text) {
    if (ch === "'") poly([[x + 2, 0], [x + 20, 0], [x + 13, 42], [x + 2, 42]])
    else if (ch === '1') { down(x + h, 0, mid); down(x + h, mid, H) }
    else for (const s of SEGMENTS[ch] ?? '') {
      if (s === 'a') across(x, h); if (s === 'g') across(x, mid); if (s === 'd') across(x, H - h)
      if (s === 'f') down(x + h, 0, mid); if (s === 'b') down(x + W - h, 0, mid)
      if (s === 'e') down(x + h, mid, H); if (s === 'c') down(x + W - h, mid, H)
    }
    x += advance(ch)
  }
  const alpha = c.getImageData(0, 0, width, height).data
  let glow = new Float32Array(width * height)
  for (let i = 0; i < glow.length; i++) glow[i] = alpha[i * 4 + 3]
  for (let pass = 0; pass < 3; pass++) glow = blur(blur(glow, width, height, 1, 11), width, height, width, 11)
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < glow.length; i++) { data[i * 4] = alpha[i * 4 + 3]; data[i * 4 + 1] = Math.min(255, glow[i] * 1.25); data[i * 4 + 3] = 255 }
  return { data, width, height, digit: H / height }
}

function blur(src: Float32Array, w: number, h: number, stride: number, r: number) {
  const out = new Float32Array(src.length), along = stride === 1 ? w : h, lines = stride === 1 ? h : w, step = stride === 1 ? w : 1
  for (let line = 0; line < lines; line++) {
    let sum = 0; const o = line * step
    for (let i = -r; i < along; i++) {
      if (i + r < along) sum += src[o + (i + r) * stride]
      if (i - r - 1 >= 0) sum -= src[o + (i - r - 1) * stride]
      if (i >= 0) out[o + i * stride] = sum / (2 * r + 1)
    }
  }
  return out
}
