import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'

const at = path => normalizePath(fileURLToPath(new URL(path, import.meta.url)))
const shared = at('../client/src/')
const overrides = at('./src/overrides/')
// The app shares the web client's screens. A file in src/overrides replaces the client file at the same path.
const useOverrides = {
  name: 'ios-overrides', enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer || !(source.startsWith('.') || source.startsWith(shared))) return null
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    const file = found && normalizePath(found.id).split('?')[0]
    if (!file?.startsWith(shared)) return null
    const replacement = overrides + file.slice(shared.length)
    return existsSync(replacement) ? replacement : null
  }
}
// Tailwind's reset would also clear the spacing Ionic sets on its own elements, including the notch and home bar.
const keepIonicSpacing = {
  name: 'keep-ionic-spacing', enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/src/app.css')) return null
    const reset = /\*,\s*(::?after)/
    if (!reset.test(code)) throw new Error('Tailwind reset not found. Check keepIonicSpacing in vite.config.js.')
    return { code: code.replace(reset, ':where(:not(.ios)), $1'), map: null }
  }
}
export default defineConfig({
  plugins: [useOverrides, react(), tailwindcss(), keepIonicSpacing],
  resolve: { alias: { '@app': shared.replace(/\/$/, ''), '@domain': at('../server/src/domain'), '@server': at('../server/src') }, dedupe: ['react', 'react-dom', 'react-router', '@tanstack/react-query', 'zod'] },
  server: { fs: { allow: [at('..')] } },
  build: { target: 'safari16', chunkSizeWarningLimit: 1500 }
})
