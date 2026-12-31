import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'

const at = path => normalizePath(fileURLToPath(new URL(path, import.meta.url)))
const shared = at('../client/src/')
// The online edition shares its screens with the web client and its frame with the offline phone app.
// A file in src/overrides replaces the client file at the same path. These come from the offline app.
const phone = at('../mobile/src/overrides/')
const FROM_PHONE = ['components/Page.jsx', 'components/Sheet.jsx']
const useOverrides = {
  name: 'online-overrides', enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !(source.startsWith('.') || source.startsWith(shared))) return null
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    const file = found && normalizePath(found.id).split('?')[0]
    if (!file?.startsWith(shared)) return null
    const path = file.slice(shared.length)
    const replacement = at('./src/overrides/') + path
    return existsSync(replacement) ? replacement : FROM_PHONE.includes(path) ? phone + path : null
  }
}
// Tailwind's reset would also clear the spacing Ionic sets on its own elements.
const keepIonicSpacing = {
  name: 'keep-ionic-spacing', enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/src/app.css')) return null
    const reset = /\*,\s*(::?after)/
    if (!reset.test(code)) throw new Error('Tailwind reset not found. Check keepIonicSpacing in vite.config.js.')
    return { code: code.replace(reset, ':where(:not(.ios)), $1'), map: null }
  }
}
// The phone apps ("vite build --mode phone") open with MG Wallet's splash, drawn with this app's own mark.
const splash = {
  name: 'phone-splash',
  async transformIndexHtml(html) {
    const { mark } = await import('./src/overrides/config/brand.js')
    const from = readFileSync(at('../mobile/index.html'), 'utf8')
    const style = /<style>[\s\S]*?<\/style>/.exec(from)[0], picture = /<div id="splash"[\s\S]*?<\/div>.*<\/div>/.exec(from)[0]
    const ring = mark.ring.map(([colour, d]) => `<path pathLength="1" stroke="${colour}" d="${d}" />`).join('')
    return html.replace('</head>', `${style}</head>`).replace('<div id="root"></div>', `<div id="root"></div>${picture.replace(/(<svg[^>]*>).*(<\/svg>)/, `$1${ring}$2`)}`)
  }
}
export default defineConfig(({ mode }) => ({
  plugins: [useOverrides, react(), tailwindcss(), keepIonicSpacing, mode === 'phone' && splash],
  resolve: { alias: { '@app': shared.replace(/\/$/, ''), '@mobile': at('../mobile/src'), '@domain': at('../server/src/domain'), '@server': at('../server/src') }, dedupe: ['react', 'react-dom', 'react-router', '@tanstack/react-query', 'zod'] },
  server: { fs: { allow: [at('..')] } },
  build: { target: 'safari16', chunkSizeWarningLimit: 1500, outDir: mode === 'phone' ? 'dist/phone' : 'dist' }
}))
