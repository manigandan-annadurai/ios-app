// The Supabase Edge Function. "npm run build:function -w online" makes one file of it in supabase/functions/ledger.
import { createRemoteJWKSet, jwtVerify } from 'jose'
import postgres from 'postgres'
import { createFiles } from './files.js'
import { createHandler } from './handler.js'
import { options } from './postgres.js'

const { SUPABASE_URL, SUPABASE_DB_URL } = Deno.env.toObject() // both are set by Supabase
const issuer = `${SUPABASE_URL}/auth/v1`
const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`))
const sql = postgres(SUPABASE_DB_URL, options)
Deno.serve(createHandler({
  files: createFiles({ url: SUPABASE_URL }),
  verify: async token => (await jwtVerify(token, keys, { issuer, audience: 'authenticated', algorithms: ['ES256', 'RS256'] })).payload,
  begin: work => sql.begin(tx => work((text, values) => tx.unsafe(text, values)))
}))
