import express from 'express'
import helmet from 'helmet'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { config } from './config.js'
import { errorHandler } from './http/errors.js'
import { api } from './routes/index.js'

export function createApp() {
  const app = express()
  app.set('trust proxy', config.trustProxy)
  app.use(helmet({
    contentSecurityPolicy: { directives: { styleSrc: ["'self'", "'unsafe-inline'"], upgradeInsecureRequests: null } },
    strictTransportSecurity: config.production
  }))
  app.get('/api/health', (_req, res) => {
    const connected = mongoose.connection.readyState === 1
    res.status(connected ? 200 : 503).json({ connected })
  })
  app.use('/api/v1', express.json({ limit: '100kb' }), api)

  // In production one process serves the built client and the API from the same origin.
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url))
  if (config.production && existsSync(dist)) {
    app.use(express.static(dist, { index: false }))
    app.get(/^\/(?!api(\/|$))/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist }))
  }
  app.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'That address was not found.' } }))
  app.use(errorHandler)
  return app
}
