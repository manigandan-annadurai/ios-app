import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Host header is kept so the API can confirm that requests are same-origin.
const target = process.env.API_TARGET || 'http://127.0.0.1:5000'
const proxy = { '/api': { target, changeOrigin: false } }
export default defineConfig({ plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } })
