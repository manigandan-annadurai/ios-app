import 'dotenv/config'
import mongoose from 'mongoose'
import { createApp } from './app.js'
import { config } from './config.js'
import { ensureIndexes } from './models/index.js'

const server = createApp().listen(config.port, config.host, err => {
  if (err) { console.error(`Port ${config.port} is not available.`); process.exit(1) }
  console.log(`API listening on http://${config.host}:${config.port}`)
})
async function connect() {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 })
    await ensureIndexes()
    console.log('MongoDB connected')
  } catch {
    console.error('MongoDB is not reachable. Check MONGODB_URI. Retrying in 5 seconds.')
    setTimeout(connect, 5000)
  }
}
connect()
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await mongoose.disconnect(); process.exit(0) }))
