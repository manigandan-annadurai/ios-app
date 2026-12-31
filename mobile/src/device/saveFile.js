import { Capacitor } from '@capacitor/core'
import { Ledgerly } from './bridge.js'
import { isAndroid } from './phone.js'

const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s) }
// Opens the share sheet on iPhone, asks where to save on Android, or downloads in the browser preview. False if the person closed it without saving.
export async function saveFile({ name, type, text, bytes }) {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([bytes ?? text], { type }))
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return true
  }
  const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const file = { path: name, directory: Directory.Cache, ...(!bytes && { encoding: Encoding.UTF8 }) }
  // Written in pieces, because a backup with photos is too large to hand over at once. A piece never ends inside a character.
  const size = 3 * 1024 * 1024
  let end = 0
  do {
    const start = end
    end = Math.min(start + size, (bytes ?? text).length)
    if (!bytes && /[\ud800-\udbff]/.test(text[end - 1])) end++
    const data = bytes ? toBase64(bytes.subarray(start, end)) : text.slice(start, end)
    await (start ? Filesystem.appendFile({ ...file, data }) : Filesystem.writeFile({ ...file, data }))
  } while (end < (bytes ?? text).length)
  const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache })
  try {
    if (isAndroid) return (await Ledgerly.saveFile({ uri, name, type })).saved
    await Share.share({ title: name, files: [uri] })
    return true
  } catch (err) { if (!/cancel/i.test(err?.message)) throw err; return false } finally { await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {}) }
}
