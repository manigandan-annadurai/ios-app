// Makes one file of server/index.js and the phone app's data code, which is how Supabase wants a function.
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'

const at = path => fileURLToPath(new URL(path, import.meta.url))
const version = async name => JSON.parse(await readFile(at(`../node_modules/${name}/package.json`), 'utf8')).version
const libraries = { name: 'libraries', setup(b) { b.onResolve({ filter: /^(postgres|jose|zod)$/ }, async ({ path }) => ({ path: `npm:${path}@${await version(path)}`, external: true })) } }
const { metafile } = await build({
  entryPoints: [at('server/index.js')], outfile: at('supabase/functions/ledger/index.ts'), bundle: true, format: 'esm', target: 'es2022', platform: 'neutral', charset: 'utf8', metafile: true, plugins: [libraries],
  alias: { '@domain': at('../server/src/domain'), '@server': at('../server/src'), '@mobile': at('../mobile/src') },
  banner: { js: '// @ts-nocheck\n// Made by "npm run build:function -w online". Change the source in online/server, not this file.' }
})
for (const [file, { bytes }] of Object.entries(metafile.outputs)) console.log(file, `${Math.round(bytes / 1024)} KB`)
