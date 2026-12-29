// Measures date boxes in Safari's engine, which draws them in its own style. The page uses the built stylesheet.
// Prints the sizes and fails if a date box differs from the text box above it. Usage: node datecheck.mjs [port]
import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'

const assets = new URL('../dist/assets/', import.meta.url)
const css = readdirSync(assets).filter(f => f.endsWith('.css')).map(f => readFileSync(new URL(f, assets), 'utf8')).join('\n')
const row = (name, type, extra = '') => `<label class="block min-w-0"><span class="mb-1.5 block text-sm font-semibold">${name}</span><input class="control" type="${type}" data-name="${name}" ${extra}></label>`
const page = `<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width"><title>Date boxes</title><style>${css}</style>
<body style="padding:20px;overflow:auto;position:static"><div class="space-y-5">${row('Text', 'text', 'value="Text box"')}${row('Date', 'date', 'value="2026-12-29"')}${row('Empty date', 'date')}
<div class="grid grid-cols-2 gap-3">${row('Half text', 'text')}${row('Half date', 'date', 'value="2026-12-29"')}</div>${row('Before the fix', 'date', 'value="2026-12-29" style="-webkit-appearance:auto;appearance:auto"')}</div>
<script>addEventListener('load', () => setTimeout(() => fetch('/result', { method: 'POST', body: JSON.stringify([...document.querySelectorAll('input')].map(i => { const r = i.getBoundingClientRect(); return [i.dataset.name, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10] })) }), 500))</script>`
const server = createServer(async (req, res) => {
  if (req.url !== '/result') return res.setHeader('content-type', 'text/html; charset=utf-8').end(page)
  let body = ''
  for await (const part of req) body += part
  res.end()
  const sizes = Object.fromEntries(JSON.parse(body).map(([name, w, h]) => [name, `${w} x ${h}`]))
  console.log('Date boxes:', JSON.stringify(sizes))
  const good = sizes.Date === sizes.Text && sizes['Empty date'] === sizes.Text && sizes['Half date'] === sizes['Half text']
  console.log(good ? 'Date boxes match the text boxes' : 'Date boxes do not match the text boxes')
  // Stays up a little longer, so a screenshot still shows the page.
  setTimeout(() => process.exit(good ? 0 : 1), 6000)
}).listen(Number(process.argv[2]) || 8123, '127.0.0.1')
setTimeout(() => { console.log('Date boxes: Safari did not answer'); process.exit(1) }, 150_000)
