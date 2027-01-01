// The whole cloud side in one process: the function, the database library it uses on Supabase, and a small Postgres.
import '../../mobile/tests/aliases.js'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import postgres from 'postgres'
import { openPostgres } from './postgres.js'
const { createHandler } = await import('../server/handler.js')
const { options } = await import('../server/postgres.js')

export async function openCloud() {
  const db = await openPostgres()
  const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' })
  await server.start()
  const sql = postgres({ ...options, max: 1, host: '127.0.0.1', port: Number(server.getServerConn().split(':').pop()), user: 'postgres', database: 'postgres', ssl: false })
  // A test token is the claims themselves. The real one is checked by the jose library in server/index.js.
  // Supabase Storage: the files here, and their names in Postgres, where its owner rules are checked as the person who asks.
  const blobs = new Map()
  const asked = (token, work) => sql.begin(async tx => { await tx`select set_config('request.jwt.claims', ${token}, true)`; await tx`set local role authenticated`; return work(tx) })
  const files = {
    put: async (name, bytes, { token }) => { await asked(token, tx => tx`insert into storage.objects (bucket_id, name) values ('receipts', ${name}) on conflict (bucket_id, name) do update set name = excluded.name`); blobs.set(name, bytes) },
    get: (name, { token }) => asked(token, async tx => (await tx`select 1 from storage.objects where name = ${name}`).length ? blobs.get(name) : null),
    remove: async (names, { token }) => { for (const { name } of await asked(token, tx => tx`delete from storage.objects where name in ${tx(names)} returning name`)) blobs.delete(name) }
  }
  const handler = createHandler({ files, verify: async token => JSON.parse(token), begin: work => sql.begin(tx => work((text, values) => tx.unsafe(text, values))) })
  return {
    sql, handler, blobs, files,
    async register(name = 'Priya', email = 'priya@example.com', id = crypto.randomUUID()) {
      const session = crypto.randomUUID()
      await sql`insert into auth.users values (${id}, ${email}, ${sql.json({ name })})`
      await sql`insert into auth.sessions values (${session}, ${id})`
      return { sub: id, session_id: session, role: 'authenticated', email }
    },
    async call(claims, method, path, body, headers = {}) {
      const res = await handler(new Request(`https://x.supabase.co/functions/v1/ledger${path}`, { method, headers: { ...(claims && { Authorization: `Bearer ${JSON.stringify(claims)}` }), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }))
      const file = res.headers.get('Content-Disposition')
      return { status: res.status, headers: res.headers, data: res.status === 204 ? null : file ? { name: /"(.+)"/.exec(file)[1], bytes: new Uint8Array(await res.arrayBuffer()) } : await res.json() }
    },
    async close() { await sql.end({ timeout: 1 }); await server.stop(); await db.close() }
  }
}
