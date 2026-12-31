// The real cloud function over HTTP for the page tests, with a small Postgres that is gone afterwards.
import { createServer } from 'node:http'
import { openCloud } from '../tests/cloud.js'

const cloud = await openCloud()
createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = Buffer.concat(chunks)
  if (req.url === '/register') { const { name, email, id } = JSON.parse(body); return res.end(JSON.stringify(await cloud.register(name, email, id))) }
  const answer = await cloud.handler(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: body.length ? body : undefined }))
  res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()))
}).listen(5197, '127.0.0.1')
