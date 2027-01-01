// Runs the phone app's own data code (mobile/src/local) on Postgres, so both editions always give the same figures.
import { DEFAULT_CATEGORIES, categoryKey } from '@domain/categories.js'
import { connect, newId } from '@mobile/local/database.js'
import { HAS_RECEIPT } from '@mobile/local/ledger.js'

const known = new Map()
const HAS_PHOTO = `EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'receipts' AND o.name = t.ownerId::text || '/' || t.id || '.jpg') AS hasReceipt`
// That code is written for SQLite. These are the only differences its statements run into.
export function toPostgres(sql) {
  if (known.has(sql)) return known.get(sql)
  let n = 0
  let text = sql.replaceAll(HAS_RECEIPT, HAS_PHOTO) // the photos are files in Supabase Storage
  const ignore = /^\s*INSERT OR IGNORE\b/i.test(text)
  text = text.replace(/INSERT OR IGNORE\b/i, 'INSERT')
  // Quoted text stays as it is. Postgres would lower the case of a name that is not in double quotes.
  text = text.split(/('(?:[^']|'')*')/).map((part, i) => i % 2 ? part : part.replace(/\b[a-z]+[A-Z]\w*/g, '"$&"').replace(/\?/g, () => `$${++n}`).replace(/\bLIKE\b/g, 'ILIKE')).join('')
  if (ignore) text += ' ON CONFLICT DO NOTHING'
  if (known.size < 500) known.set(sql, text)
  return text
}
// Postgres hands over whole numbers this large as text. Every amount is far below the limit, so a larger one is a fault.
function wholeNumber(text) {
  const n = Number(text)
  if (!Number.isSafeInteger(n)) throw new Error('A number is out of range.')
  return n
}
// For the "postgres" library. Few connections, because every running copy of the function has its own.
export const options = { max: 3, idle_timeout: 20, prepare: false, onnotice: () => {}, types: { whole: { to: 20, from: [20, 1700], serialize: String, parse: wholeNumber } } }

// query(text, values) answers rows, inside a transaction that belongs to this request alone.
// Everything after the role change follows the owner rule of each table (supabase/migrations).
export async function asPerson(query, claims, { writes }, work) {
  // A token outlives "Sign out on all devices" and a deleted account by up to an hour, so the sign-in itself is looked up.
  const [live] = await query('SELECT 1 AS yes FROM auth.sessions WHERE id = $1::uuid AND user_id = $2::uuid', [claims.session_id, claims.sub])
  if (!live) return { signedOut: true }
  await query(`SELECT set_config('request.jwt.claims', $1, true), set_config('search_path', 'ledger', true), set_config('statement_timeout', '8000', true)`, [JSON.stringify({ sub: claims.sub, role: 'authenticated', session_id: claims.session_id })])
  await query('SET LOCAL ROLE authenticated', [])
  // Changes by one person wait for each other, as on a phone. Two devices can still read at the same time.
  await query(`SELECT pg_advisory_xact_lock${writes ? '' : '_shared'}(hashtextextended($1, 0))`, [claims.sub])
  const all = async (sql, values) => (await query(toPostgres(sql), values)).map(({ ownerId, ...row }) => row)
  const db = connect({ all, run: all })
  if (!await db.value('SELECT EXISTS (SELECT 1 FROM categories)') && !await db.value('SELECT onboardedAt FROM profile')) {
    for (const [kind, rows] of Object.entries(DEFAULT_CATEGORIES)) for (const [name, icon] of rows) await db.run('INSERT OR IGNORE INTO categories (id, kind, name, nameKey, icon) VALUES (?, ?, ?, ?, ?)', newId(), kind, name, categoryKey(name), icon)
  }
  return { result: await work(db) }
}
