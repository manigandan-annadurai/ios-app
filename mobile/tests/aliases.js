import { registerHooks } from 'node:module'
const server = new URL('../../server/src/', import.meta.url).href
registerHooks({ resolve: (name, context, next) => next(name.replace(/^@domain\//, `${server}domain/`).replace(/^@server\//, server), context) })
