// A small Postgres inside the tests, with the real migrations. Supabase's own parts are stood in for.
import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'

const folder = new URL('../supabase/migrations/', import.meta.url)
const SUPABASE = `
create role anon; create role authenticated;
create schema auth; grant usage on schema auth, public to anon, authenticated;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade);
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
alter default privileges in schema public grant execute on functions to anon, authenticated;`
export async function openPostgres() {
  const db = new PGlite()
  await db.exec(SUPABASE)
  for (const file of (await readdir(folder)).sort()) await db.exec(await readFile(new URL(file, folder), 'utf8'))
  return db
}
