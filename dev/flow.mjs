// Full check of the built app. Run `npm run build && npx vite preview --port 4173` first.
// Usage: node dev/flow.mjs <case> <screenshot folder> [heic file]
import { existsSync, readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
const [name, dir, heic] = process.argv.slice(2), URL_ = process.env.URL_ ?? 'http://localhost:4173/'
const shot = (n) => page.screenshot({ path: `${dir}/${name}-${n}.png` })
const problems = [], log = (...a) => console.log(`[${name}]`, ...a)
const expect = (ok, what) => { log(ok ? 'ok  ' : 'FAIL', what); if (!ok) process.exitCode = 1 }
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
const sizes = { phone, small: { ...phone, viewport: { width: 375, height: 553 }, deviceScaleFactor: 2 }, turned: { ...phone, viewport: { width: 844, height: 390 } }, laptop: { viewport: { width: 1280, height: 800 } }, short: { viewport: { width: 1366, height: 650 } }, iphone: { ...phone, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }, webkit: phone, extras: phone, camera: phone, cameraturned: { ...phone, viewport: { width: 844, height: 390 } }, camerasmall: { ...phone, viewport: { width: 375, height: 553 } }, blocked: phone }
const browser = name === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: name.startsWith('camera') ? ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(existsSync(`${dir}/feed.mjpeg`) ? [`--use-file-for-fake-video-capture=${dir}/feed.mjpeg`] : [])] : [] })
const context = await browser.newContext({ ...sizes[name], acceptDownloads: true })
if (name === 'iphone') await context.addInitScript(() => {
  window.shared = []; navigator.canShare = () => true
  navigator.share = async ({ files }) => { if (!navigator.userActivation.isActive) throw new DOMException('', 'NotAllowedError'); window.shared.push([files[0].name, files[0].type, files[0].size]); if (window.shared.length === 1) throw new DOMException('', 'AbortError') }
})
const page = await context.newPage(); page.setDefaultTimeout(20000)
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) }); page.on('pageerror', (e) => problems.push(e.message))
const outside = []; page.on('request', (r) => { if (!r.url().startsWith(URL_) && !/^(blob|data):/.test(r.url())) outside.push(r.url()) })
const pick = (f) => page.getByTestId('library').setInputFiles(f)
const btn = (n, exact = true) => page.getByRole('button', { name: n, exact })
const saveName = name === 'turned' || name === 'cameraturned' ? 'Save photo' : 'Save'
const ready = () => page.waitForFunction((n) => [...document.querySelectorAll('button')].some((b) => b.textContent === n && !b.disabled), saveName, { timeout: 45000 })
const jpegSize = (b) => { for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2) } }
const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), btn(saveName).click()]); const b = readFileSync(await d.path()); return { name: d.suggestedFilename(), size: jpegSize(b), bytes: b } }
const wait = (ms) => page.waitForTimeout(ms)
const T = 'test-photos/', computer = name === 'laptop' || name === 'short'
await page.goto(URL_); await btn(computer ? 'Coming soon' : 'Choose photo').waitFor(); await wait(500); await shot('1-home')
if (computer) {
  expect(await btn('Coming soon').isDisabled(), 'download button says coming soon'); expect(await btn('Choose photo').count() === 0, 'no editor on computers')
  await page.locator('.looks').scrollIntoViewIfNeeded(); await page.getByRole('button', { name: /^LM4/ }).scrollIntoViewIfNeeded(); await btn('LM4', false).click(); await page.waitForLoadState('networkidle'); await wait(600)
  expect(await page.getByRole('img', { name: /LM4 Cine/ }).isVisible(), 'films can be tried on the page'); await shot('2-films')
  await page.locator('.landing').evaluate((n) => n.scrollTo(0, n.scrollHeight)); await wait(200); await shot('3-end')
} else if (name.startsWith('camera')) {
  await btn('Take photo').click(); await page.waitForFunction(() => { const c = document.querySelector('.finder canvas'); return c && c.getBoundingClientRect().height > 100 }); await wait(500); await shot('2-live')
  const fps = await page.evaluate(() => new Promise((done) => { const g = document.querySelector('.finder canvas').getContext('webgl2'), real = g.viewport; let n = 0; g.viewport = function (...a) { if (a[2] === g.canvas.width) n++; return real.apply(this, a) }; setTimeout(() => { g.viewport = real; done(n / 2) }, 2000) })); log('live frames per second', fps); expect(fps > 10, 'live view keeps moving')
  await btn('LM5', false).click(); await wait(400); await shot('3-mono')
  await btn('Flip').click(); await wait(1200); expect(await page.locator('.finder.mirror').isVisible(), 'flips to the front camera')
  await btn('Flip').click(); await wait(1200)
  await btn('Take photo').click(); await btn('New photo').waitFor(); await wait(900); expect(await page.getByRole('button', { name: /^LM5/ }).getAttribute('aria-pressed') === 'true', 'shot opens in the editor with the same film'); await shot('4-editor')
  await ready(); const s = await save(); expect(/^lumi-\d{8}-\d{6}-LM5\.jpg$/.test(s.name), `saved ${s.name} at ${s.size}`)
  await btn('New photo').click(); await btn('Flip').waitFor(); await wait(800); expect(await page.locator('.finder canvas').isVisible(), 'back returns to the camera'); await btn('Home').click(); await btn('Choose photo').waitFor(); expect(true, 'back again returns home')
} else if (name === 'blocked') {
  await btn('Take photo').click(); await page.getByText("isn't allowed to use the camera").waitFor(); await wait(200); await shot('2'); expect(true, 'explains refused camera access')
  await page.getByTestId('phone-camera').setInputFiles(T + 'car.jpg'); await btn('New photo').waitFor(); expect(true, "phone's own camera still works")
} else if (name === 'extras') {
  await pick({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }); await page.getByRole('alert').waitFor(); expect((await page.getByRole('alert').textContent()).includes("isn't a photo"), 'wrong file type explained')
  await pick({ name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('hi') }); await page.getByText("couldn't be opened").waitFor(); expect(true, 'damaged photo explained'); await shot('error')
  if (heic) { await pick(heic); await btn('New photo').waitFor({ timeout: 40000 }); await ready(); const s = await save(); expect(s.size[0] > 1000, `HEIC opened and saved at ${s.size}`); await shot('heic'); await btn('New photo').click(); await btn('Choose photo').waitFor(); expect(true, 'back returns home') }
  await pick(T + 'skater.jpg'); await ready()
  await page.evaluate(() => { const g = document.querySelector('.photo canvas').getContext('webgl2'); window.x = g.getExtension('WEBGL_lose_context'); window.x.loseContext() }); await page.getByText('preview paused').waitFor(); await btn('LM4', false).click()
  await page.evaluate(() => window.x.restoreContext()); await page.getByText('preview paused').waitFor({ state: 'detached' }).catch(() => {}); await ready(); await wait(300); await shot('restored')
  expect((await save()).name === 'skater-LM4.jpg', 'recovers after losing the graphics context')
  await page.evaluate(() => navigator.serviceWorker.ready); await wait(1000); await page.reload(); await context.setOffline(true); await page.reload(); await btn('Choose photo').waitFor(); await pick(T + 'car.jpg'); await ready(); const s = await save(); expect(s.size.join() === '3648,5472', 'opens, edits and saves offline'); await shot('offline')
  problems.splice(0, problems.length, ...problems.filter((p) => !/ERR_INTERNET|Failed to load/.test(p)))
} else {
  await pick(T + 'car.jpg'); await btn('LM1', false).waitFor(); await wait(900); await shot('2-tall')
  await ready(); await btn('LM3', false).click(); expect(await btn(saveName).isDisabled(), 'Save waits after a change'); await ready()
  const inside = await page.evaluate(() => { const v = document.querySelector('.stage').getBoundingClientRect(), c = document.querySelector('.photo canvas').getBoundingClientRect(); return c.left >= v.left - 1 && c.right <= v.right + 1 && c.top >= v.top - 1 && c.bottom <= v.bottom + 1 && c.height > 100 })
  expect(inside, 'whole photo visible')
  const pixels = () => page.locator('.photo').screenshot()
  const before = await pixels(), box = await page.locator('.photo').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await wait(150); const held = await pixels(); await shot('3-held'); await page.mouse.up(); await wait(150)
  expect(!before.equals(held), 'hold shows the original'); expect(await page.getByText('Hold photo to see original').isVisible(), 'letting go returns to the film')
  const side = saveName === 'Save photo'
  if (!side) { await btn('Adjust').click(); await page.getByRole('button', { name: /^Glow/ }).click(); await wait(200) }
  await (side ? page.getByRole('group', { name: 'Light leaks' }).getByRole('button', { name: '3' }) : page.getByRole('group', { name: 'Glow' }).getByRole('button', { name: '5' })).click(); await wait(300); await shot('4-adjust')
  if (!side) { await btn('Date').click() }
  await btn('On').click(); await page.getByLabel('Date on the photo').fill('1998-07-11'); expect(await page.getByText("'98 07 11").isVisible(), 'date can be changed'); await wait(300); await shot('5-date')
  if (!side) await btn('Frame').click()
  await btn('Instant').click(); await wait(300); await shot('6-frame'); await ready()
  if (name === 'iphone') { await btn('Save').click(); await page.getByText('choose "Save Image"').waitFor(); await btn('Save').click(); await wait(200); log('shared', JSON.stringify(await page.evaluate(() => window.shared))); expect((await page.evaluate(() => window.shared.length)) === 2, 'share sheet opens straight from the tap') }
  else { const s = await save(); expect(s.size[0] > 3648 && s.size[1] > 5472, `saved ${s.name} at ${s.size}, ${(s.bytes.length / 1e6).toFixed(1)} MB`); expect(!s.bytes.includes('Exif') , 'no camera or location data in the file'); expect(await page.getByText('Saved to your downloads').isVisible(), 'says it saved'); await shot('7-saved') }
  await btn('New photo').click(); await btn('Choose photo').waitFor(); await pick(T + 'friends.jpg'); await btn('LM2', false).click(); await wait(900); await shot('8-wide')
  const small = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => [b.textContent, b.getBoundingClientRect()]).filter(([, r]) => r.height < 44 || r.width < 40).map(([t, r]) => `${t} ${r.width | 0}x${r.height | 0}`)); expect(!small.length, 'tap targets large enough ' + small)
  const over = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)); expect(!over.length, 'no text overflow ' + over)
}
expect(!problems.length, 'no page errors ' + problems.slice(0, 4).join(' | ')); expect(!outside.length, 'nothing sent anywhere else ' + outside.slice(0, 3))
await browser.close()
