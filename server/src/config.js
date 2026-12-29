const env = process.env
export const config = {
  production: env.NODE_ENV === 'production',
  port: Number(env.PORT) || 5000,
  host: env.HOST || '127.0.0.1',
  mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ledgerly',
  clientOrigin: env.CLIENT_ORIGIN || null,
  trustProxy: Number(env.TRUST_PROXY) || 0,
  sessionDays: 14,
  timezone: 'Asia/Kolkata',
  currency: 'INR'
}
export const clock = { now: () => new Date() }
