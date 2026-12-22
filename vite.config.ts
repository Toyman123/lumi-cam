import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Lists every built file in the service worker so the installed app opens without internet. */
function offline(): Plugin {
  return {
    name: 'lumi-offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const hash = createHash('sha256')
        const files = ['./']
        for (const [name, item] of Object.entries(bundle)) {
          const body = item.type === 'chunk' ? item.code : item.source
          hash.update(name).update(body)
          // The film-*.webp pictures are only for the page computers see.
          // The HEIC converter is several MB and iPhones don't need it. It is cached the first time it's used.
          if (body.length < 1_500_000 && name !== 'index.html' && !name.includes('/film-')) files.push('./' + name)
        }
        for (const name of readdirSync('public')) { hash.update(name).update(readFileSync('public/' + name)); files.push('./' + name) }
        const source = readFileSync('src/sw.js', 'utf8')
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__FILES__', JSON.stringify(files))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}

// Previewing uses the live site's security headers, so tests run under the same rules.
const headers = Object.fromEntries(
  (JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers as { key: string; value: string }[]).map((h) => [h.key, h.value]),
)

export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  worker: { format: 'es' },
  preview: { headers },
})
