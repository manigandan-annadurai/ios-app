import { Capacitor } from '@capacitor/core'
import { ApiError } from '@app/lib/request.js'
import { openDatabase } from '../../local/database.js'
import { request } from '../../local/router.js'

export * from '@app/lib/request.js'

let opening
// Opened once. A failed open is forgotten, so "Try again" really tries again.
const database = () => opening ??= (Capacitor.isNativePlatform() ? import('../../local/driver-native.js') : import('../../local/driver-web.js'))
  .then(m => m.createDriver()).then(openDatabase).catch(err => { opening = undefined; throw err })

async function call(method, path, options) {
  try { return await request(await database(), method, path, options) } catch (err) {
    if (err.status) throw new ApiError(err.message, err)
    console.error('On-device data error', err?.message)
    throw new ApiError('Your data on this phone could not be read or saved. Try again.', { status: 500, code: 'device' })
  }
}
export const api = {
  get: path => call('GET', path), post: (path, body, key) => call('POST', path, { body, key }), put: (path, body) => call('PUT', path, { body }),
  patch: (path, body) => call('PATCH', path, { body }), delete: path => call('DELETE', path),
  async download(path) {
    const { name, text } = await call('GET', path)
    if (!Capacitor.isNativePlatform()) {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
      Object.assign(document.createElement('a'), { href: url, download: name }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      return
    }
    const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    try { await Share.share({ title: name, files: [uri] }) } catch (err) { if (!/cancel/i.test(err?.message)) throw err } finally { await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {}) }
  }
}
export const eraseDevice = async () => (await database()).erase()
