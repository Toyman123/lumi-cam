// Usage: node dev/shot.mjs <url path> <output.png> [width] [height]
import { chromium } from 'playwright'
const [path, out, w = 1400, h = 900] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: +w, height: +h } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text())); page.on('pageerror', (e) => console.log('error:', e.message))
await page.goto('http://localhost:5199/' + path)
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }).catch(() => console.log('not ready'))
await page.screenshot({ path: out, fullPage: true }); await browser.close()
