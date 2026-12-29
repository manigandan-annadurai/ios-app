export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message)
    Object.assign(this, { status, code, fields })
  }
}
export const notFound = what => new AppError(404, 'not_found', `${what} was not found.`)
export const conflict = (message, code = 'conflict') => new AppError(409, code, message)
export const invalid = (message, field) => new AppError(422, 'validation', message, field ? { [field]: message } : undefined)

export function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err)
  let known = err instanceof AppError ? err : null
  if (!known && err?.code === 11000) known = conflict('That already exists.', 'duplicate')
  if (!known && err?.type === 'entity.parse.failed') known = new AppError(400, 'bad_json', 'The request is not valid JSON.')
  if (!known && err?.type === 'entity.too.large') known = new AppError(413, 'too_large', 'The request is too large.')
  if (!known) {
    // Name and location only. Messages from the database can contain record values.
    console.error('Unhandled error', err?.name, String(err?.stack).split('\n').find(line => line.includes('at ')))
    known = new AppError(500, 'internal', 'Something went wrong on our side. Try again.')
  }
  res.status(known.status).json({ error: { code: known.code, message: known.message, fields: known.fields } })
}
