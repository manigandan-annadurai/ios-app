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
for (const folder of [`${res}/drawable-xxxhdpi`, '../public/splash']) mkdirSync(at(folder), { recursive: true })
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
</style><h1>${brand.name}</h1><p>${brand.line}</p>`
const whole = `<img src="${logo}" style="width:200px;left:50px;top:0">`
// Android scales by screen density: 1x, 2x and 3x are mdpi, xhdpi and xxhdpi.
for (const [scale, folder] of [[1, 'mdpi'], [2, 'xhdpi'], [3, 'xxhdpi']]) {
  const png = await draw(whole + art, 300, 330, scale)
  save(`${sets}/LaunchArt.imageset/launch-art@${scale}x.png`, png)
  save(`${res}/drawable-${folder}/launch_art.png`, png)
}
save('../public/splash/words.png', await draw(art, 300, 330, 3))
save(`${sets}/LaunchBack.imageset/launch-back.png`, await draw(green(512), 512, 512))
copyFileSync(at(`${sets}/LaunchBack.imageset/launch-back.png`), at(`${res}/drawable-nodpi/launch_back.png`))
// iOS rounds the corners of the icon itself.
save(`${sets}/AppIcon.appiconset/AppIcon-512@2x.png`, await draw(green(1024) + placed(1024, 0.88), 1024, 1024))
// Android's icon is 108 wide and only the middle circle of 66 is sure to be seen.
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
// The layers of the moving logo in splash.html: the pouch behind the coin, the whole coin, and the pouch in front of it.
const layers = await tab.evaluate(async src => {
  const SIZE = 1254, X = 614, Y = 448, R = 422.5, FACE = 371 // the coin: its centre, its edge, and where the flat face ends
  const image = new Image(); image.src = src; await image.decode()
  const sheet = () => { const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }); return canvas.getContext('2d', { willReadFrequently: true }) }
  const original = sheet(); original.drawImage(image, 0, 0, SIZE, SIZE)
  // The upper edge of the pouch's front, from the left lip to the right one.
  const EDGE = [[168, 585], [172, 597], [180, 607], [200, 618], [230, 627], [265, 634], [300, 639], [340, 645], [380, 656], [420, 672], [460, 693], [500, 717], [540, 742], [570, 758], [600, 769], [615, 771], [635, 769], [660, 761], [700, 739], [740, 716], [780, 692], [820, 672], [860, 656], [900, 645], [940, 637], [980, 631], [1010, 626], [1040, 618], [1065, 608], [1077, 597], [1080, 585]]
  const edge = new Path2D(); EDGE.forEach(([x, y]) => edge.lineTo(x, y))
  const below = new Path2D(edge); below.lineTo(SIZE, 585); below.lineTo(SIZE, SIZE); below.lineTo(0, SIZE); below.lineTo(0, 585); below.closePath()
  const height = x => { const i = Math.max(1, EDGE.findIndex(p => p[0] >= x)), [a, b] = [EDGE[i - 1], EDGE[i]]; return x <= 168 || x >= 1080 ? 585 : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) }

  // The pouch hides the lower part of the coin and shades the part above its edge. Both are filled with the coin's own copper.
  const coin = sheet(), from = original.getImageData(0, 0, SIZE, SIZE).data, picture = coin.createImageData(SIZE, SIZE), to = picture.data
  const near = (x, y, c) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = (i, j) => from[((y0 + j) * SIZE + x0 + i) * 4 + c]; return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy }
  const between = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)))
  // The rupee sign and a little around it stay as they are.
  const dark = sheet(), sign = dark.createImageData(SIZE, SIZE)
  for (let y = 190; y < 700; y++) for (let x = 410; x < 850; x++) { const i = (y * SIZE + x) * 4; if (from[i] < 110) sign.data[i + 3] = 255 }
  dark.putImageData(sign, 0, 0)
  const wide = sheet(); wide.filter = 'blur(7px)'; wide.drawImage(dark.canvas, 0, 0)
  const keep = wide.getImageData(0, 0, SIZE, SIZE).data
  // A smooth copper made from the clean parts of the face, and from the opposite edge of it at the bottom.
  const clean = sheet(), known = clean.createImageData(SIZE, SIZE)
  for (let y = 60; y < 840; y++) for (let x = 230; x < 1000; x++) {
    const r = Math.hypot(x - X, y - Y), i = (y * SIZE + x) * 4, other = y > height(x) - 110
    if (r > 362 || (other ? r < 334 || y < Y + 60 : keep[i + 3] > 0)) continue
    const j = other ? ((2 * Y - y) * SIZE + 2 * X - x) * 4 : i
    for (let c = 0; c < 3; c++) known.data[i + c] = from[j + c]
    known.data[i + 3] = 255
  }
  clean.putImageData(known, 0, 0)
  const soft = sheet(); soft.filter = 'blur(38px)'; for (let i = 0; i < 14; i++) soft.drawImage(clean.canvas, 0, 0)
  const copper = soft.getImageData(0, 0, SIZE, SIZE).data
  for (let y = 20; y < 875; y++) for (let x = 185; x < 1045; x++) {
    const dx = x - X, dy = y - Y, r = Math.hypot(dx, dy), i = (y * SIZE + x) * 4
    if (r > R + 1) continue
    const made = between(y, height(x) - 120, height(x) - 35) * (1 - between(keep[i + 3], 2, 60))
    const rim = between(r, FACE - 4, FACE + 4)
    for (let c = 0; c < 3; c++) {
      const own = made < 1 ? from[i + c] : 0
      const filled = made > 0 ? rim * (rim && near(X - dx, Y - dy, c)) + (1 - rim) * copper[i + c] : 0
      to[i + c] = own * (1 - made) + filled * made
    }
    to[i + 3] = 255 * between(r, R + 0.5, R - 0.5)
  }
  coin.putImageData(picture, 0, 0)

  // Behind the coin: the two corners as they are, and a dark inside that only shows while the coin is out.
  const back = sheet(), inside = new Path2D('M196 523C320 478 908 478 1034 519L1080 590L1040 640L615 790L200 640L170 590Z')
  const deep = back.createLinearGradient(0, 490, 0, 770); deep.addColorStop(0, '#7a3d17'); deep.addColorStop(0.25, '#43200c'); deep.addColorStop(1, '#1d0a02')
  back.fillStyle = deep; back.fill(inside)
  const arch = new Path2D('M190 526C320 478 908 478 1040 522')
  back.save(); back.beginPath(); back.arc(X, Y, R, 0, 7); back.clip()
  for (const [color, thick] of [['#a85f2c', 20], ['#e0935a', 12], ['#ffe3c4', 3]]) { back.strokeStyle = color; back.lineWidth = thick; back.stroke(arch) }
  back.restore()
  const corners = sheet(); corners.drawImage(image, 0, 0, SIZE, SIZE); corners.clearRect(0, 0, SIZE, 500)
  corners.globalCompositeOperation = 'destination-out'; corners.beginPath(); corners.arc(X, Y, R + 1, 0, 7); corners.fill(); corners.clearRect(0, 700, SIZE, SIZE)
  back.drawImage(corners.canvas, 0, 0)

  const front = sheet(); front.save(); front.clip(below); front.drawImage(image, 0, 0, SIZE, SIZE); front.restore()
  // The soft shade that the edge of the pouch throws on the coin.
  const shade = sheet(); shade.filter = 'blur(14px)'; shade.strokeStyle = '#3a1600'; shade.lineWidth = 26; shade.globalAlpha = 0.55; shade.stroke(edge); shade.filter = 'none'; shade.globalAlpha = 1
  shade.globalCompositeOperation = 'destination-in'; shade.fill(inside)
  front.globalCompositeOperation = 'destination-over'; front.drawImage(shade.canvas, 0, 0)

  const small = c => { const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }), s = canvas.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(c, 0, 0, 600, 600); return canvas.toDataURL('image/webp', 0.92).split(',')[1] }
  return { whole: small(original.canvas), back: small(back.canvas), coin: small(coin.canvas), front: small(front.canvas) }
}, logo)
for (const [name, data] of Object.entries(layers)) writeFileSync(at(`../public/splash/${name}.webp`), Buffer.from(data, 'base64'))
await browser.close()
