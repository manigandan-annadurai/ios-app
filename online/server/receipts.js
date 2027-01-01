// The receipt paths of the web API. The phone keeps a photo in its own database; here it is a file, known by its name.
import { AppError } from '@server/http/errors.js'
import { getTransaction, isReceipt, MAX_RECEIPT } from '@mobile/local/ledger.js'

export const LARGEST_PHOTO = MAX_RECEIPT + 1000 // characters of the whole request
const MOST = 300 // photos of one person, so nobody can fill the storage that everyone shares
const PATH = /^\/transactions\/([a-f\d]{24})(\/receipt)?$/i
const START = 'data:image/jpeg;base64,'
const mine = `FROM storage.objects WHERE bucket_id = 'receipts'` // the owner rule leaves only this person's files
const toText = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s) }
const refuse = (message, fields) => { throw new AppError(422, 'validation', message, fields) }

// Answers undefined for every other path. inLedger(work) runs work(db) as the person who asks, and writes are all-or-nothing.
export async function answerReceipt({ method, path, body, owner, who, files, inLedger }) {
  if (path === '/receipts' && method === 'DELETE') { // before an account is deleted
    for (;;) {
      const names = await inLedger(db => db.raw(`SELECT name ${mine} LIMIT 100`))
      if (!names.length) return null
      await files.remove(names.map(n => n.name), who)
    }
  }
  const [, id, photo] = PATH.exec(path) ?? []
  if (!photo) return undefined
  const name = `${owner}/${id.toLowerCase()}.jpg`
  const kept = db => db.value(`SELECT EXISTS (SELECT 1 ${mine} AND name = ?)`, name)
  if (method === 'GET') {
    if (!await inLedger(kept)) return null
    const bytes = await files.get(name, who)
    return bytes && { image: START + toText(bytes) }
  }
  if (method === 'DELETE') {
    if (await inLedger(kept)) await files.remove([name], who)
    return null
  }
  if (method !== 'PUT') return undefined
  const image = body?.image
  let bytes
  try { bytes = isReceipt(image) && Uint8Array.from(atob(image.slice(START.length)), c => c.charCodeAt(0)) } catch { /* not base64 */ }
  if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) refuse('This photo cannot be saved. Choose another one.', { image: 'This photo cannot be saved. Choose another one.' })
  await inLedger(async db => {
    await getTransaction(db, id.toLowerCase())
    if (await db.value(`SELECT COUNT(*) ${mine} AND name <> ?`, name) >= MOST) refuse(`You have ${MOST} receipt photos, which is the most an account can keep. Remove one you no longer need.`)
  })
  await files.put(name, bytes, who)
  return null
}
/** After a transaction is deleted. A photo that stays behind is still private, and goes with the account. */
export async function dropReceipt({ method, path, owner, who, files }) {
  const [, id, photo] = PATH.exec(path) ?? []
  if (method !== 'DELETE' || !id || photo) return
  await files.remove([`${owner}/${id.toLowerCase()}.jpg`], who).catch(err => console.error('A photo was not deleted', err?.code))
}
