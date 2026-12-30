import { Capacitor } from '@capacitor/core'
import { ApiError } from '@app/lib/request.js'
import { isAndroid } from '../../device/phone.js'
import { Ledgerly } from '../../device/bridge.js'
import { createBackup, readBackup, restoreBackup } from '../../local/backup.js'
import { openDatabase } from '../../local/database.js'
import { request } from '../../local/router.js'

export * from '@app/lib/request.js'

let opening
// Opened once. A failed open is forgotten, so "Try again" really tries again.
const database = () => opening ??= (Capacitor.isNativePlatform() ? import('../../local/driver-native.js') : import('../../local/driver-web.js'))
  .then(m => m.createDriver()).then(openDatabase).catch(err => { opening = undefined; throw err })

async function safely(work) {
  try { return await work(await database()) } catch (err) {
    if (err.status) throw new ApiError(err.message, err)
    console.error('On-device data error', err?.message)
    throw new ApiError('Your data on this phone could not be read or saved. Try again.', { status: 500, code: 'device' })
  }
}
const call = (method, path, options) => safely(db => request(db, method, path, options))

const toBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s) }
// Opens the share sheet on iPhone, asks where to save on Android, or downloads in the browser preview. False if the person closed it without saving.
async function saveFile({ name, type, text, bytes }) {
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
export const api = {
  get: path => call('GET', path), post: (path, body, key) => call('POST', path, { body, key }), put: (path, body) => call('PUT', path, { body }),
  patch: (path, body) => call('PATCH', path, { body }), delete: path => call('DELETE', path),
  download: async path => saveFile(await call('GET', path))
}
export const eraseDevice = async () => (await database()).erase()

export const makeBackup = () => safely(db => db.transaction(createBackup))
export const saveBackup = async () => saveFile({ ...await makeBackup(), type: 'application/json' })
export async function openBackup(file) {
  if (file.size > 300_000_000) throw new ApiError('This file is too large to be an MG Wallet backup.', { status: 422, code: 'bad_backup' })
  const text = await file.text().catch(() => { throw new ApiError(`The file could not be opened. If it is in ${isAndroid ? 'Google Drive, download it' : 'iCloud Drive, download it in the Files app'} first.`, { status: 422, code: 'bad_backup' }) })
  return safely(async () => readBackup(text))
}
export const restore = backup => safely(db => db.transaction(tx => restoreBackup(tx, backup)))
