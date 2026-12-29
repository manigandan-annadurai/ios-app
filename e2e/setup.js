import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const uri = process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/ledgerly_e2e'
// The e2e database is rebuilt for each run and dropped afterwards.
export default async function setup() {
  const mongoose = createRequire(new URL('../server/package.json', import.meta.url))('mongoose')
  const clear = async () => {
    const connection = await mongoose.createConnection(uri).asPromise()
    for (const collection of await connection.db.collections()) await collection.deleteMany({})
    await connection.close()
  }
  await clear()
  const seed = spawnSync(process.execPath, ['scripts/seed-demo.js'], { cwd: 'server', env: { ...process.env, MONGODB_URI: uri, NODE_ENV: 'development' }, encoding: 'utf8' })
  if (seed.status) throw new Error(seed.stderr)
  return clear
}
