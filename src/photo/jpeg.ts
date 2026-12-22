/**
 * Baseline JPEG encoder that accepts the picture a strip at a time.
 * Phones limit how large a canvas can be; writing strips avoids needing one,
 * and the file carries no camera or location data because none is ever added.
 */
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]
const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99]
const CHROMA = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...Array(32).fill(99)]
const DC_L = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]
const DC_C = [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]
const hex = (s: string) => s.match(/../g)!.map((h) => parseInt(h, 16))
const AC_L = [[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d], hex('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa')]
const AC_C = [[0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 0x77], hex('0001020311040521310612415107617113223281081442 91a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa'.replace(' ', ''))]

function codes([counts, values]: number[][]) {
  const code = new Uint16Array(256), size = new Uint8Array(256)
  let c = 0, k = 0
  for (let length = 1; length <= 16; length++) { for (let i = 0; i < counts[length - 1]; i++) { code[values[k]] = c++; size[values[k++]] = length } c <<= 1 }
  return { code, size }
}
const scaled = (table: number[], quality: number) => {
  const s = quality < 50 ? 5000 / quality : 200 - quality * 2
  return table.map((v) => Math.min(255, Math.max(1, Math.floor((v * s + 50) / 100))))
}
const AAN = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.5411961, 0.275899379]

export class JpegEncoder {
  private parts: Uint8Array[] = []
  private buffer = new Uint8Array(1 << 20)
  private at = 0
  private bits = 0
  private count = 0
  private dc = [0, 0, 0]
  private tables: { divide: Float32Array; dc: ReturnType<typeof codes>; ac: ReturnType<typeof codes> }[]
  private block = new Float32Array(64)
  private coef = new Int32Array(64)

  constructor(private width: number, height: number, quality = 93) {
    const luma = scaled(LUMA, quality), chroma = scaled(CHROMA, quality)
    const divide = (t: number[]) => Float32Array.from(t, (v, i) => 1 / (v * AAN[i >> 3] * AAN[i & 7] * 8))
    const l = { divide: divide(luma), dc: codes(DC_L), ac: codes(AC_L) }, c = { divide: divide(chroma), dc: codes(DC_C), ac: codes(AC_C) }
    this.tables = [l, c, c]
    const word = (n: number) => [n >> 8, n & 255]
    const segment = (marker: number, body: number[]) => [0xff, marker, ...word(body.length + 2), ...body]
    const huffman = (id: number, [counts, values]: number[][]) => [id, ...counts, ...values]
    this.raw([
      0xff, 0xd8, ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
      ...segment(0xdb, [0, ...ZIGZAG.map((z) => luma[z]), 1, ...ZIGZAG.map((z) => chroma[z])]),
      ...segment(0xc0, [8, ...word(height), ...word(width), 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]),
      ...segment(0xc4, [...huffman(0, DC_L), ...huffman(0x10, AC_L), ...huffman(1, DC_C), ...huffman(0x11, AC_C)]),
      ...segment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]),
    ])
  }

  private raw(bytes: number[]) { for (const b of bytes) this.buffer[this.at++] = b }

  private put(code: number, size: number) {
    this.bits = (this.bits << size) | code; this.count += size
    while (this.count >= 8) {
      const b = (this.bits >>> (this.count - 8)) & 255
      this.buffer[this.at++] = b
      if (b === 255) this.buffer[this.at++] = 0
      this.count -= 8
    }
    this.bits &= (1 << this.count) - 1
  }

  /** Adds the next rows. Every strip except the last must be a multiple of 8 rows tall. */
  add(rgba: Uint8Array, rows: number) {
    const { width, block } = this
    for (let y = 0; y < rows; y += 8) {
      for (let x = 0; x < width; x += 8) {
        for (let part = 0; part < 3; part++) {
          for (let j = 0, k = 0; j < 8; j++) {
            const line = Math.min(y + j, rows - 1) * width
            for (let i = 0; i < 8; i++, k++) {
              const p = (line + Math.min(x + i, width - 1)) * 4, r = rgba[p], g = rgba[p + 1], b = rgba[p + 2]
              block[k] = part === 0 ? 0.299 * r + 0.587 * g + 0.114 * b - 128 : part === 1 ? -0.168736 * r - 0.331264 * g + 0.5 * b : 0.5 * r - 0.418688 * g - 0.081312 * b
            }
          }
          this.encode(part)
        }
        if (this.at > this.buffer.length - 4096) this.flush()
      }
    }
  }

  private flush() { this.parts.push(this.buffer.slice(0, this.at)); this.at = 0 }

  private encode(part: number) {
    const { block, coef } = this, t = this.tables[part]
    for (let i = 0; i < 64; i += 8) transform(block, i, 1)
    for (let i = 0; i < 8; i++) transform(block, i, 8)
    let last = 0
    for (let i = 0; i < 64; i++) { const z = ZIGZAG[i], v = Math.round(block[z] * t.divide[z]); coef[i] = v; if (v) last = i }
    const value = (v: number, size: number) => this.put(v < 0 ? v + (1 << size) - 1 : v, size)
    const diff = coef[0] - this.dc[part]; this.dc[part] = coef[0]
    let size = 32 - Math.clz32(Math.abs(diff))
    this.put(t.dc.code[size], t.dc.size[size]); if (size) value(diff, size)
    let run = 0
    for (let i = 1; i <= last; i++) {
      if (!coef[i]) { run++; continue }
      while (run > 15) { this.put(t.ac.code[0xf0], t.ac.size[0xf0]); run -= 16 }
      size = 32 - Math.clz32(Math.abs(coef[i]))
      const symbol = (run << 4) | size
      this.put(t.ac.code[symbol], t.ac.size[symbol]); value(coef[i], size); run = 0
    }
    if (last < 63) this.put(t.ac.code[0], t.ac.size[0])
  }

  finish() {
    if (this.count) this.put((1 << (8 - this.count)) - 1, 8 - this.count)
    this.raw([0xff, 0xd9]); this.flush()
    return new Blob(this.parts as BlobPart[], { type: 'image/jpeg' })
  }
}

/** Fast 8-point DCT (Arai, Agui, Nakajima). */
function transform(d: Float32Array, o: number, s: number) {
  const a = d[o], b = d[o + s], c = d[o + 2 * s], e = d[o + 3 * s], f = d[o + 4 * s], g = d[o + 5 * s], h = d[o + 6 * s], i = d[o + 7 * s]
  const t0 = a + i, t7 = a - i, t1 = b + h, t6 = b - h, t2 = c + g, t5 = c - g, t3 = e + f, t4 = e - f
  const p0 = t0 + t3, p3 = t0 - t3, p1 = t1 + t2, p2 = t1 - t2
  d[o] = p0 + p1; d[o + 4 * s] = p0 - p1
  const z1 = (p2 + p3) * 0.707106781
  d[o + 2 * s] = p3 + z1; d[o + 6 * s] = p3 - z1
  const q0 = t4 + t5, q1 = t5 + t6, q2 = t6 + t7
  const z5 = (q0 - q2) * 0.382683433, z2 = 0.5411961 * q0 + z5, z4 = 1.306562965 * q2 + z5, z3 = q1 * 0.707106781
  const z11 = t7 + z3, z13 = t7 - z3
  d[o + 5 * s] = z13 + z2; d[o + 3 * s] = z13 - z2; d[o + s] = z11 + z4; d[o + 7 * s] = z11 - z4
}
