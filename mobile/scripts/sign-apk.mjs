// Signs an Android app file: node sign-apk.mjs unsigned.apk signed.apk key.pem cert.pem
// GitHub builds it unsigned, because the key must stay on your computer. Android only updates an app that is signed with the same key.
// This writes "APK Signature Scheme v2", which Android 7 and later read: https://source.android.com/docs/security/features/apksigning/v2
import { createHash, createPrivateKey, sign, verify, X509Certificate } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const RSA_SHA256 = 0x0103
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }
const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b }
const sized = (...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length), body]) }
const sha256 = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest() }

function signApk(apk, key, certificate) {
  const end = apk.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'))
  if (end < 0) throw new Error('This is not an app file.')
  const directory = apk.readUInt32LE(end + 16)
  if (apk.subarray(directory - 16, directory).toString('latin1') === 'APK Sig Block 42') throw new Error('This app file is already signed.')
  const chunks = []
  for (const part of [apk.subarray(0, directory), apk.subarray(directory, end), apk.subarray(end)]) {
    for (let i = 0; i < part.length; i += 1 << 20) { const chunk = part.subarray(i, i + (1 << 20)); chunks.push(sha256(Buffer.from([0xa5]), u32(chunk.length), chunk)) }
  }
  const digest = sha256(Buffer.from([0x5a]), u32(chunks.length), ...chunks)
  const signed = Buffer.concat([sized(sized(u32(RSA_SHA256), sized(digest))), sized(sized(certificate.raw)), sized()])
  const signature = sign('sha256', signed, key)
  if (!verify('sha256', signed, certificate.publicKey, signature)) throw new Error('The key and the certificate do not belong together.')
  const publicKey = certificate.publicKey.export({ type: 'spki', format: 'der' })
  const scheme = sized(sized(sized(signed), sized(sized(u32(RSA_SHA256), sized(signature))), sized(publicKey)))
  const pair = Buffer.concat([u64(scheme.length + 4), u32(0x7109871a), scheme])
  const size = u64(pair.length + 24)
  const block = Buffer.concat([size, pair, size, Buffer.from('APK Sig Block 42', 'latin1')])
  const tail = Buffer.from(apk.subarray(end))
  tail.writeUInt32LE(directory + block.length, 16)
  return Buffer.concat([apk.subarray(0, directory), block, apk.subarray(directory, end), tail])
}
const [from, to, key, certificate] = process.argv.slice(2)
if (!certificate) throw new Error('Usage: node sign-apk.mjs unsigned.apk signed.apk key.pem cert.pem')
writeFileSync(to, signApk(readFileSync(from), createPrivateKey(readFileSync(key)), new X509Certificate(readFileSync(certificate))))
console.log(`Signed ${to}`)
