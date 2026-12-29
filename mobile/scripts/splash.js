// Redraws the splash artwork, app icon and favicon after a change to the name, tagline or mark: node mobile/scripts/splash.js
import { chromium } from '@playwright/test'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { brand, mark } from '../../client/src/config/brand.js'

const at = path => fileURLToPath(new URL(path, import.meta.url))
const sets = '../ios/App/App/Assets.xcassets'
const font = readFileSync(at('../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')).toString('base64')
// Marks a picture as sRGB. Without it the launch screen shows stronger colours than the app does.
const save = (path, png) => {
  const chunk = Buffer.from([0, 0, 0, 1, 0x73, 0x52, 0x47, 0x42, 0, 0, 0, 0, 0])
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 9)), 9)
  writeFileSync(at(path), png.includes('sRGB') ? png : Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]))
}
const letter = `<path d="${mark.m}" fill="none" stroke="#f6f7f3" stroke-width="80" stroke-linecap="round" stroke-linejoin="round"/>`
const ring = mark.ring.map(([colour, d]) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="88"/>`).join('')
const track = mark.ring.map(([, d]) => `<path d="${d}"/>`).join('')
const back = '<defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="#14574a"/><stop offset="1" stop-color="#0a2b25"/></linearGradient></defs>'
// 300 x 330 points. The centre of the ring is at 150, 100, which sits 90 above the middle of the screen.
// The ring is only a faint track here. The app draws the colours in once it has opened.
const page = `<style>
  @font-face { font-family: M; src: url(data:font/woff2;base64,${font}); font-weight: 200 800 }
  body { margin: 0; width: 300px; height: 330px; font-family: M; text-align: center; -webkit-font-smoothing: antialiased }
  svg { position: absolute; left: 50px; top: 0 }
  h1, p { position: absolute; margin: 0 }
  h1 { left: 0; width: 300px; top: 208px; font-size: 38px; line-height: 1.2; font-weight: 750; letter-spacing: -0.035em; color: #f6f7f3 }
  p { left: 30px; width: 240px; top: 262px; font-size: 17px; line-height: 1.45; font-weight: 500; color: #c5f4d8 }
</style><svg width="200" height="200" viewBox="0 0 1024 1024"><g fill="none" stroke="#c5f4d8" stroke-width="88" opacity="0.12">${track}</g>${letter}</svg>
<h1>${brand.name}</h1><p>${brand.line}</p>`
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
for (const scale of [1, 2, 3]) {
  const tab = await browser.newPage({ viewport: { width: 300, height: 330 }, deviceScaleFactor: scale })
  await tab.setContent(page)
  await tab.evaluate(() => document.fonts.ready)
  save(`${sets}/LaunchArt.imageset/launch-art@${scale}x.png`, await tab.screenshot({ omitBackground: true }))
}
// iOS rounds the corners of the icon itself. The background picture is stretched to fill any screen.
const draw = async (size, svg, path) => {
  const tab = await browser.newPage({ viewport: { width: size, height: size } })
  await tab.setContent(`<style>body { margin: 0 } svg { display: block }</style><svg width="${size}" height="${size}" viewBox="0 0 1024 1024">${back}<rect width="1024" height="1024" fill="url(#b)"/>${svg}</svg>`)
  save(path, await tab.screenshot())
}
await draw(1024, ring + letter, `${sets}/AppIcon.appiconset/AppIcon-512@2x.png`)
await draw(512, '', `${sets}/LaunchBack.imageset/launch-back.png`)
await browser.close()
writeFileSync(at('../../client/public/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="288" fill="#10483d"/>${ring}${letter}</svg>\n`)
copyFileSync(at(`${sets}/LaunchArt.imageset/launch-art@3x.png`), at('../public/launch-art.png'))
