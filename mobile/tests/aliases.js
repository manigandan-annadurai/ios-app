import { registerHooks } from 'node:module'
const server = new URL('../../server/src/', import.meta.url).href
registerHooks({ resolve: (name, context, next) => next(name.replace(/^@app\//, new URL('../../client/src/', import.meta.url).href).replace(/^@mobile\//, new URL('../src/', import.meta.url).href).replace(/^@domain\//, `${server}domain/`).replace(/^@server\//, server), context) })
