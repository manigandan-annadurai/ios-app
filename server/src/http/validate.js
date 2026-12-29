import { AppError } from './errors.js'

function parse(schema, input) {
  const result = schema.safeParse(input ?? {})
  if (result.success) return result.data
  const fields = {}
  for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message
  throw new AppError(422, 'validation', Object.values(fields)[0], fields)
}
export const body = schema => (req, _res, next) => { req.input = parse(schema, req.body); next() }
export const query = schema => (req, _res, next) => { req.filters = parse(schema, req.query); next() }
