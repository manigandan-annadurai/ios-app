// Redraws the splash artwork after a change to the name, tagline or mark: node mobile/scripts/splash.js
import { chromium } from '@playwright/test'
import { copyFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brand } from '../../client/src/config/brand.js'

const at = path => fileURLToPath(new URL(path, import.meta.url))
const set = '../ios/App/App/Assets.xcassets/SplashArt.imageset'
const font = readFileSync(at('../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')).toString('base64')
// 300 x 260 points. The spine is centred on x = 12 and the base rule on y = 104, where the full-screen lines cross.
const page = `<style>
  @font-face { font-family: M; src: url(data:font/woff2;base64,${font}); font-weight: 200 800 }
  body { margin: 0; width: 300px; height: 260px; font-family: M; -webkit-font-smoothing: antialiased }
  svg { position: absolute; left: 0; top: 0 }
  h1, p { position: absolute; left: 34px; margin: 0 }
  h1 { top: 126px; font-size: 40px; line-height: 1.2; font-weight: 750; letter-spacing: -0.035em; color: #f6f7f3 }
  p { top: 184px; width: 230px; font-size: 17px; line-height: 1.45; font-weight: 500; color: #c5f4d8 }
</style><svg width="100" height="116"><path d="M12 8v96h72M42 26h42M42 56h42" fill="none" stroke="#c5f4d8" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h1>${brand.name}</h1><p>${brand.line}</p>`
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
for (const scale of [1, 2, 3]) {
  const tab = await browser.newPage({ viewport: { width: 300, height: 260 }, deviceScaleFactor: scale })
  await tab.setContent(page)
  await tab.evaluate(() => document.fonts.ready)
  await tab.screenshot({ path: at(`${set}/splash-art@${scale}x.png`), omitBackground: true })
}
await browser.close()
copyFileSync(at(`${set}/splash-art@3x.png`), at('../public/splash-art.png'))
