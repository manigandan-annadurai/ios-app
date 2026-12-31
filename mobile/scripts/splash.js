// Redraws the splash artwork, app icon and favicon after a change to the name, tagline or mark: node mobile/scripts/splash.js, or for the online edition: node mobile/scripts/splash.js online
import { chromium } from '@playwright/test'
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'

const online = process.argv[2] === 'online'
const { brand, mark } = await import(online ? '../../online/src/overrides/config/brand.js' : '../../client/src/config/brand.js')
const app = online ? '../../online' : '..'
const at = path => fileURLToPath(new URL(path, import.meta.url))
const sets = `${app}/ios/App/App/Assets.xcassets`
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
// Android scales by screen density: 1x, 2x and 3x are mdpi, xhdpi and xxhdpi.
const res = `${app}/android/app/src/main/res`
for (const [scale, folder] of [[1, 'mdpi'], [2, 'xhdpi'], [3, 'xxhdpi']]) copyFileSync(at(`${sets}/LaunchArt.imageset/launch-art@${scale}x.png`), at(`${res}/drawable-${folder}/launch_art.png`))
// iOS rounds the corners of the icon itself. The background picture is stretched to fill any screen.
const draw = async (size, svg, path) => {
  const tab = await browser.newPage({ viewport: { width: size, height: size } })
  await tab.setContent(`<style>body { margin: 0 } svg { display: block }</style><svg width="${size}" height="${size}" viewBox="0 0 1024 1024">${back}<rect width="1024" height="1024" fill="url(#b)"/>${svg}</svg>`)
  save(path, await tab.screenshot())
}
await draw(1024, ring + letter, `${sets}/AppIcon.appiconset/AppIcon-512@2x.png`)
await draw(512, '', `${sets}/LaunchBack.imageset/launch-back.png`)
await browser.close()
copyFileSync(at(`${sets}/LaunchBack.imageset/launch-back.png`), at(`${res}/drawable-nodpi/launch_back.png`))
writeFileSync(at(online ? '../../online/public/favicon.svg' : '../../client/public/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="288" fill="#10483d"/>${ring}${letter}</svg>\n`)
copyFileSync(at(`${sets}/LaunchArt.imageset/launch-art@3x.png`), at(`${app}/public/launch-art.png`))

// Android draws the mark from lines. An adaptive icon is 108 wide and shows the middle 72, so the 1024 square sits in one of 1536.
const vector = (size, view, body) => `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${view}" android:viewportHeight="${view}">\n${body}</vector>\n`
const line = (d, colour, width, round = '') => `    <path android:pathData="${d}" android:strokeColor="${colour}" android:strokeWidth="${width}"${round && ' android:strokeLineCap="round" android:strokeLineJoin="round"'} />\n`
const drawn = one => mark.ring.map(([colour, d]) => line(d, one ?? colour, 88)).join('')
const inside = body => `<group android:translateX="256" android:translateY="256">\n${body}</group>\n`
const write = (name, text) => writeFileSync(at(`${res}/${name}.xml`), text)
if (!online) write('drawable/ring', vector(200, 1024, drawn())) // behind the lock
write('drawable/ic_front', vector(108, 1536, inside(drawn() + line(mark.m, '#F6F7F3', 80, true))))
write('drawable/ic_plain', vector(108, 1536, inside(drawn('#FFFFFF') + line(mark.m, '#FFFFFF', 80, true))))
if (!online) write('drawable/ic_reminder', vector(24, 1024, drawn('#FFFFFF') + line(mark.m, '#FFFFFF', 80, true)))
write('mipmap-anydpi-v26/ic_launcher', `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/launch_back" />
    <foreground android:drawable="@drawable/ic_front" />
    <monochrome android:drawable="@drawable/ic_plain" />
</adaptive-icon>
`)
