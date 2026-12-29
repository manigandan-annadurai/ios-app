import { after, before } from 'node:test'
import { financeSuite } from '../finance-suite.js'
import { newUser, startApi } from './harness.js'

let api
before(async () => { api = await startApi() })
after(() => api?.stop())
financeSuite(options => newUser(api.origin, options))
