import { amountOf, type Curve, type Film, type Steps } from './films'
import { layoutFor, type Frame } from './layout'
import { BLUR, BRIGHT, FILM, MIX, VERTEX } from './shaders'
import { drawStamp } from './stamp'

export interface Look { film: Film; steps: Steps; frame: Frame; /** ISO date, or null for no stamp. */ date: string | null }
export interface Region { x: number; y: number; width: number; height: number }

type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
interface Resources {
  film: Program; bright: Program; blur: Program; mix: Program
  photo: WebGLTexture; glow: WebGLTexture; stamp: WebGLTexture; target: WebGLFramebuffer; output: WebGLTexture
  luts: Map<string, WebGLTexture>; stampFor: string | null; stampSize: { width: number; height: number; digit: number }
  float: boolean; outputSize: string
}

export class ContextLostError extends Error { constructor() { super('The graphics context was lost') } }

/** Smooth curve through the points without overshooting (monotone cubic). */
export function sampleCurve(points: Curve, x: number) {
  let i = 0
  while (i < points.length - 2 && x > points[i + 1][0]) i++
  const slope = (n: number) => (points[n + 1][1] - points[n][1]) / (points[n + 1][0] - points[n][0])
  const tangent = (n: number) => {
    if (n === 0) return slope(0)
    if (n === points.length - 1) return slope(n - 1)
    const a = slope(n - 1), b = slope(n)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const [x0, y0] = points[i], [x1, y1] = points[i + 1], w = x1 - x0, t = (x - x0) / w
  const t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * w * tangent(i) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * w * tangent(i + 1)
}

export class FilmRenderer {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private res: Resources | null = null
  private photo: ImageBitmap | null = null
  onLost?: () => void
  onRestored?: () => void

  constructor() {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    this.canvas.addEventListener('webglcontextlost', this.lost)
    this.canvas.addEventListener('webglcontextrestored', this.restored)
    this.res = this.build()
  }

  private lost = (event: Event) => { event.preventDefault(); this.res = null; this.onLost?.() }
  private restored = () => { this.res = this.build(); if (this.photo) this.setPhoto(this.photo); this.onRestored?.() }

  get ready() { return !!this.res && !this.gl.isContextLost() }
  get maxTexture() { return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number || 4096 }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.removeEventListener('webglcontextrestored', this.restored)
    this.canvas.remove()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
    this.res = null
  }

  private need() { if (!this.res || this.gl.isContextLost()) throw new ContextLostError(); return this.res }

  private compile(fragment: string): Program {
    const gl = this.gl, program = gl.createProgram()!
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error')
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'Link error')
    const cache = new Map<string, WebGLUniformLocation | null>()
    return { program, at: (name) => { if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name)); return cache.get(name)! } }
  }

  private texture(filter: number = this.gl.LINEAR) {
    const gl = this.gl, texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }

  private build(): Resources {
    const gl = this.gl
    const float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
    gl.bindVertexArray(gl.createVertexArray())
    gl.disable(gl.DITHER)
    return {
      film: this.compile(FILM), bright: this.compile(BRIGHT), blur: this.compile(BLUR), mix: this.compile(MIX),
      photo: this.texture(gl.LINEAR_MIPMAP_LINEAR), glow: this.texture(), stamp: this.texture(gl.LINEAR_MIPMAP_LINEAR),
      output: this.texture(gl.NEAREST), target: gl.createFramebuffer()!, luts: new Map(), stampFor: null,
      stampSize: { width: 1, height: 1, digit: 1 }, float, outputSize: '',
    }
  }

  private bind(unit: number, texture: WebGLTexture) { this.gl.activeTexture(this.gl.TEXTURE0 + unit); this.gl.bindTexture(this.gl.TEXTURE_2D, texture) }

  /** The working copy of the photo. The glow is always measured from this copy, so every output size gets the same glow. */
  setPhoto(photo: ImageBitmap) {
    this.photo = photo
    this.load(photo, photo.width, photo.height)
  }

  /** Shows a moment from the live camera. */
  setFrame(video: HTMLVideoElement) { this.load(video, video.videoWidth, video.videoHeight) }

  private load(source: ImageBitmap | HTMLVideoElement, width: number, height: number) {
    const res = this.need(), gl = this.gl
    this.bind(0, res.photo)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)

    const size = (long: number) => { const s = long / Math.max(width, height); return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))] as const }
    const small = size(256), tiny = size(128)
    const internal = res.float ? gl.RGBA16F : gl.RGBA8, type = res.float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE
    const temp: WebGLTexture[] = []
    const make = ([w, h]: readonly [number, number], into?: WebGLTexture) => {
      const t = into ?? this.texture(); if (!into) temp.push(t)
      this.bind(0, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null); return t
    }
    const pass = (p: Program, from: WebGLTexture, to: WebGLTexture, [w, h]: readonly [number, number], set?: () => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, res.target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0)
      gl.viewport(0, 0, w, h); gl.useProgram(p.program); this.bind(0, from)
      gl.uniform1i(p.at('u_tex'), 0); gl.uniform2f(p.at('u_size'), w, h); set?.(); gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const blur = (from: WebGLTexture, dims: readonly [number, number], sigma: number) => {
      const a = make(dims), b = make(dims)
      const dir = (x: number, y: number) => () => { gl.uniform2f(res.blur.at('u_dir'), x, y); gl.uniform1f(res.blur.at('u_sigma'), sigma) }
      pass(res.blur, from, a, dims, dir(1, 0)); pass(res.blur, a, b, dims, dir(0, 1)); return b
    }
    const bright = make(small)
    pass(res.bright, res.photo, bright, small)
    const near = blur(bright, small, 4.5), wide = blur(near, tiny, 9)
    make(small, res.glow)
    pass(res.mix, near, res.glow, small, () => { this.bind(1, wide); gl.uniform1i(res.mix.at('u_a'), 0); gl.uniform1i(res.mix.at('u_b'), 1) })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    temp.forEach((t) => gl.deleteTexture(t))
  }

  private lut(film: Film) {
    const res = this.need(), gl = this.gl
    let texture = res.luts.get(film.id)
    if (!texture) {
      const data = new Float32Array(256 * 4)
      for (let i = 0; i < 256; i++) data.set([sampleCurve(film.curves.r, i / 255), sampleCurve(film.curves.g, i / 255), sampleCurve(film.curves.b, i / 255), 1], i * 4)
      gl.activeTexture(gl.TEXTURE2)
      texture = this.texture()
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 256, 1, 0, gl.RGBA, gl.FLOAT, data)
      res.luts.set(film.id, texture)
    }
    return texture
  }

  private stamp(date: string) {
    const res = this.need(), gl = this.gl
    if (res.stampFor !== date) {
      const mask = drawStamp(date)
      this.bind(3, res.stamp)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mask.width, mask.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, mask.data)
      gl.generateMipmap(gl.TEXTURE_2D)
      res.stampFor = date; res.stampSize = mask
    }
    return res.stampSize
  }

  /** Draws one tile of the finished picture. Preview, thumbnails and export all come through here. */
  private draw(look: Look, photoWidth: number, photoHeight: number, tile: Region, opts: { original?: boolean; flip?: boolean; source?: WebGLTexture; region?: Region }) {
    const res = this.need(), gl = this.gl, { film, steps } = look, at = res.film.at
    const lut = this.lut(film)
    const out = layoutFor(photoWidth, photoHeight, look.frame)
    const stamp = look.date ? this.stamp(look.date) : null
    gl.useProgram(res.film.program)
    this.bind(0, opts.source ?? res.photo); this.bind(1, res.glow); this.bind(2, lut); this.bind(3, res.stamp)
    gl.uniform1i(at('u_src'), 0); gl.uniform1i(at('u_glow'), 1); gl.uniform1i(at('u_lut'), 2); gl.uniform1i(at('u_stamp'), 3)
    gl.uniform2f(at('u_out'), out.width, out.height)
    gl.uniform2f(at('u_tile'), tile.x, tile.y)
    gl.uniform4f(at('u_photo'), out.x, out.y, photoWidth, photoHeight)
    const r = opts.region ?? { x: 0, y: 0, width: photoWidth, height: photoHeight }
    gl.uniform4f(at('u_region'), r.x / photoWidth, r.y / photoHeight, r.width / photoWidth, r.height / photoHeight)
    gl.uniform1f(at('u_flip'), opts.flip ? 1 : 0)
    gl.uniform1i(at('u_original'), opts.original ? 1 : 0)
    gl.uniform1i(at('u_frame'), look.frame === 'instant' ? 1 : look.frame === 'thin' ? 2 : 0)
    gl.uniform1i(at('u_mono'), film.mono ? 1 : 0)
    gl.uniform3fv(at('u_monoMix'), film.mono ?? [0.33, 0.34, 0.33])
    gl.uniform1f(at('u_exposure'), film.exposure); gl.uniform1f(at('u_saturation'), film.saturation)
    gl.uniform1f(at('u_skin'), film.skin); gl.uniform1f(at('u_flash'), film.flash)
    gl.uniform3fv(at('u_balance'), film.balance); gl.uniform3fv(at('u_shadows'), film.shadows)
    gl.uniform3fv(at('u_highlights'), film.highlights); gl.uniform3fv(at('u_glowTint'), film.glowTint)
    gl.uniform3f(at('u_grainFilm'), film.grain.amount, film.grain.size, film.grain.color)
    gl.uniform2fv(at('u_hues'), film.hues.flat())
    gl.uniform1f(at('u_grain'), amountOf('grain', steps.grain)); gl.uniform1f(at('u_fade'), amountOf('fade', steps.fade))
    gl.uniform1f(at('u_glowAmt'), amountOf('glow', steps.glow)); gl.uniform1f(at('u_vignette'), amountOf('vignette', steps.vignette))
    gl.uniform1f(at('u_leaks'), amountOf('leaks', steps.leaks))
    if (stamp) {
      const short = Math.min(photoWidth, photoHeight), h = (short * 0.046) / stamp.digit, w = (h * stamp.width) / stamp.height, pad = (h * (1 - stamp.digit)) / 2
      gl.uniform4f(at('u_stampRect'), 1 - (w - pad + short * 0.06) / photoWidth, 1 - (h - pad + short * 0.06) / photoHeight, w / photoWidth, h / photoHeight)
    } else gl.uniform4f(at('u_stampRect'), 0, 0, 0, 0)
    gl.viewport(0, 0, tile.width, tile.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  preview(look: Look, photoWidth: number, photoHeight: number, original: boolean) {
    const out = layoutFor(photoWidth, photoHeight, look.frame)
    if (this.canvas.width !== out.width) this.canvas.width = out.width
    if (this.canvas.height !== out.height) this.canvas.height = out.height
    this.need()
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null)
    this.draw(look, photoWidth, photoHeight, { x: 0, y: 0, width: out.width, height: out.height }, { original, flip: true })
  }

  /** Renders a tile and copies it into a larger RGBA buffer, top row first. */
  read(look: Look, photoWidth: number, photoHeight: number, tile: Region, into: Uint8Array, rowLength: number, offsetX: number, source?: { texture: WebGLTexture; region: Region }) {
    const res = this.need(), gl = this.gl, size = `${tile.width}x${tile.height}`
    if (res.outputSize !== size) {
      this.bind(0, res.output)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tile.width, tile.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      res.outputSize = size
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.output, 0)
    this.draw(look, photoWidth, photoHeight, tile, { source: source?.texture, region: source?.region })
    gl.pixelStorei(gl.PACK_ROW_LENGTH, rowLength)
    gl.readPixels(0, 0, tile.width, tile.height, gl.RGBA, gl.UNSIGNED_BYTE, into, offsetX * 4)
    gl.pixelStorei(gl.PACK_ROW_LENGTH, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (gl.isContextLost()) throw new ContextLostError()
  }

  thumbnail(film: Film, width: number, height: number) {
    const pixels = new Uint8Array(width * height * 4)
    this.read({ film, steps: film.steps, frame: 'none', date: null }, width, height, { x: 0, y: 0, width, height }, pixels, width, 0)
    return new ImageData(new Uint8ClampedArray(pixels.buffer), width, height)
  }

  /** Uploads part of the full-size photo for export. Returns null if the device handed back an empty picture. */
  uploadPart(part: ImageBitmap, solid: boolean): WebGLTexture | null {
    const res = this.need(), gl = this.gl
    while (gl.getError() !== gl.NO_ERROR) { /* clear old errors */ }
    gl.activeTexture(gl.TEXTURE0)
    const texture = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, part)
    const failed = gl.getError() !== gl.NO_ERROR
    // Some phones return blank pixels for photos they can't hold, without raising an error.
    const probe = new Uint8Array(4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.readPixels(part.width >> 1, part.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (gl.isContextLost()) throw new ContextLostError()
    if (failed || (solid && probe[3] === 0)) { gl.deleteTexture(texture); return null }
    return texture
  }
  release(texture: WebGLTexture) { this.gl.deleteTexture(texture) }
}
