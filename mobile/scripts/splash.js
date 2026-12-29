// Redraws the splash artwork, app icon and favicon after a change to the name, tagline or mark: node mobile/scripts/splash.js
import { chromium } from '@playwright/test'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brand, mark } from '../../client/src/config/brand.js'

const at = path => fileURLToPath(new URL(path, import.meta.url))
const set = '../ios/App/App/Assets.xcassets/SplashArt.imageset'
const font = readFileSync(at('../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')).toString('base64')
// 300 x 260 points. The stem of the M is centred on x = 12 and the base rule on y = 104, where the full-screen lines cross.
const page = `<style>
  @font-face { font-family: M; src: url(data:font/woff2;base64,${font}); font-weight: 200 800 }
  body { margin: 0; width: 300px; height: 260px; font-family: M; -webkit-font-smoothing: antialiased }
  svg { position: absolute; left: 0; top: 0 }
  h1, p { position: absolute; left: 34px; margin: 0 }
  h1 { top: 126px; font-size: 40px; line-height: 1.2; font-weight: 750; letter-spacing: -0.035em; color: #f6f7f3 }
  p { top: 184px; width: 230px; font-size: 17px; line-height: 1.45; font-weight: 500; color: #c5f4d8 }
</style><svg width="180" height="116"><path d="${mark}" transform="translate(12 32) scale(2)" fill="none" stroke="#c5f4d8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h1>${brand.name}</h1><p>${brand.line}</p>`
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
for (const scale of [1, 2, 3]) {
  const tab = await browser.newPage({ viewport: { width: 300, height: 260 }, deviceScaleFactor: scale })
  await tab.setContent(page)
  await tab.evaluate(() => document.fonts.ready)
  await tab.screenshot({ path: at(`${set}/splash-art@${scale}x.png`), omitBackground: true })
}
// The icon is the same page seen closer: the letters stand on the ledger's lines. iOS rounds the corners itself.
const icon = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
await icon.setContent(`<style>body { margin: 0 }</style><svg width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#10483d"/>
  <path d="M206 0V1024M0 674H1024" stroke="#c5f4d8" stroke-opacity="0.22" stroke-width="6"/>
  <path d="${mark}" transform="translate(206 350) scale(9)" fill="none" stroke="#c5f4d8" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`)
await icon.screenshot({ path: at('../ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png') })
await browser.close()
writeFileSync(at('../../client/public/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#10483D"/><path d="${mark}" transform="translate(5.8 10.6) scale(0.3)" fill="none" stroke="#C5F4D8" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`)
copyFileSync(at(`${set}/splash-art@3x.png`), at('../public/splash-art.png'))
