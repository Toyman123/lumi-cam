// Needs `npx vite --port 5199` running and test-photos/rooftop.jpg in place.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage()
page.on('pageerror', (e) => console.log('error:', e.message))
await page.goto('http://localhost:5199/dev/assets.html')
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 })
for (const [path, url] of Object.entries(await page.evaluate(() => window.out))) { const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(path, b); console.log(path, b.length) }
await browser.close()
