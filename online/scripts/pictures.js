// Redraws the icons and the opening screen after a change to the name, tagline or logo (brand/logo.webp): node online/scripts/pictures.js
import { chromium } from '@playwright/test'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { brand } from '../src/overrides/config/brand.js'

const at = path => fileURLToPath(new URL(path, import.meta.url))
const base64 = path => readFileSync(at(path)).toString('base64')
const logo = `data:image/webp;base64,${base64('../brand/logo.webp')}`
const sets = '../ios/App/App/Assets.xcassets', res = '../android/app/src/main/res'
// Marks a picture as sRGB. Without it the launch screen shows stronger colours than the app does.
const save = (path, png) => {
  const chunk = Buffer.from([0, 0, 0, 1, 0x73, 0x52, 0x47, 0x42, 0, 0, 0, 0, 0])
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 9)), 9)
  writeFileSync(at(path), png.includes('sRGB') ? png : Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]))
}
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
async function draw(html, width, height, scale = 1) {
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  await tab.setContent(`<style>body { margin: 0 } img { position: absolute }</style>${html}`)
  await tab.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]))
  const png = await tab.screenshot({ omitBackground: true })
  await tab.close()
  return png
}
// The logo in the middle of a square, with its height as a share of the square's.
const placed = (size, share) => `<img src="${logo}" style="width:${size * share}px;left:${size * (1 - share) / 2}px;top:${size * (1 - share) / 2}px">`
const green = size => `<div style="width:${size}px;height:${size}px;background:linear-gradient(to bottom right, #14574a, #0a2b25)"></div>`

// 300 x 330 points. The centre of the logo is at 150, 100, which sits 90 above the middle of the screen.
const art = `<style>
  @font-face { font-family: M; src: url(data:font/woff2;base64,${base64('../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')}); font-weight: 200 800 }
  body { font-family: M; text-align: center; -webkit-font-smoothing: antialiased }
  h1, p { position: absolute; margin: 0 }
  h1 { left: 0; width: 300px; top: 208px; font-size: 38px; line-height: 1.2; font-weight: 750; letter-spacing: -0.035em; color: #f6f7f3 }
  p { left: 30px; width: 240px; top: 262px; font-size: 17px; line-height: 1.45; font-weight: 500; color: #c5f4d8 }
</style><img src="${logo}" style="width:200px;left:50px;top:0"><h1>${brand.name}</h1><p>${brand.line}</p>`
// Android scales by screen density: 1x, 2x and 3x are mdpi, xhdpi and xxhdpi.
for (const [scale, folder] of [[1, 'mdpi'], [2, 'xhdpi'], [3, 'xxhdpi']]) {
  const png = await draw(art, 300, 330, scale)
  save(`${sets}/LaunchArt.imageset/launch-art@${scale}x.png`, png)
  save(`${res}/drawable-${folder}/launch_art.png`, png)
}
copyFileSync(at(`${sets}/LaunchArt.imageset/launch-art@3x.png`), at('../public/launch-art.png'))
save(`${sets}/LaunchBack.imageset/launch-back.png`, await draw(green(512), 512, 512))
copyFileSync(at(`${sets}/LaunchBack.imageset/launch-back.png`), at(`${res}/drawable-nodpi/launch_back.png`))
// iOS rounds the corners of the icon itself.
save(`${sets}/AppIcon.appiconset/AppIcon-512@2x.png`, await draw(green(1024) + placed(1024, 0.88), 1024, 1024))
// Android's icon is 108 wide and only the middle circle of 66 is sure to be seen.
mkdirSync(at(`${res}/drawable-xxxhdpi`), { recursive: true })
save(`${res}/drawable-xxxhdpi/ic_front.png`, await draw(placed(432, 0.6), 432, 432))
// For the pages and the browser tab.
const tab = await browser.newPage()
const webp = await tab.evaluate(async src => {
  const image = new Image(); image.src = src; await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: 192, height: 192 }), c = canvas.getContext('2d')
  c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, 192, 192)
  return canvas.toDataURL('image/webp', 0.92).split(',')[1]
}, logo)
writeFileSync(at('../public/logo.webp'), Buffer.from(webp, 'base64'))
await browser.close()
