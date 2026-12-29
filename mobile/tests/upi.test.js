import './aliases.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const { payQuery, readUpiCode, selfTransferQuery } = await import('../src/pay/upi.js')

test('a shop code keeps its own text and gains only the amount and currency', () => {
  const { payee } = readUpiCode('upi://pay?pa=kumar.stores@okbank&pn=Kumar%20Stores&mc=5411&sign=MEUC+a/b==')
  assert.equal(payee.upiId, 'kumar.stores@okbank')
  assert.equal(payee.name, 'Kumar Stores')
  assert.equal(payee.amountPaise, null)
  assert.equal(payQuery(payee, 12050), 'pa=kumar.stores@okbank&pn=Kumar%20Stores&mc=5411&sign=MEUC+a/b==&am=120.50&cu=INR')
})
test('an amount in the code is used as it is', () => {
  const { payee } = readUpiCode('UPI://PAY?pa=shop%40bank&pn=Tea+Stall&am=40.00&cu=INR#x')
  assert.deepEqual([payee.upiId, payee.name, payee.amountPaise], ['shop@bank', 'Tea Stall', 4000])
  assert.equal(payQuery(payee, 999999), 'pa=shop%40bank&pn=Tea+Stall&am=40.00&cu=INR')
  for (const am of ['', '0', '0.00']) assert.equal(payQuery(readUpiCode(`upi://pay?pa=shop@bank&am=${am}`).payee, 100), 'pa=shop@bank&am=1.00&cu=INR')
})
test('text a link cannot hold is encoded and hidden characters leave the name', () => {
  const { payee } = readUpiCode('upi://pay?pa=shop@bank&pn=कुमार Store\u202Egnp')
  assert.equal(payee.name, 'कुमार Storegnp')
  assert.match(payQuery(payee, 100), /^[\x21-\x7e]+$/)
})
test('anything else is refused with a reason', () => {
  const bad = ['https://example.com', 'hello', '00020101021126', 'upi://pay', 'upi://pay?pn=Shop', 'upi://pay?pa=nobank', 'upi://mandate?pa=shop@bank',
    'upi://pay?pa=shop@bank&pa=thief@bank', 'upi://pay?pa=shop@bank&P%41=thief@bank', 'upi://pay?pa=shop@bank&am=-5', 'upi://pay?pa=shop@bank&am=1e9', 'upi://pay?pa=shop@bank&cu=USD', 'upi://pay?pa=shop@bank&pn=%E0%A4%A', 'javascript:alert(1)', 'upi://pay?pa=shop@bank&tn=' + 'a'.repeat(3000)]
  for (const text of bad) { const r = readUpiCode(text); assert.ok(r.problem && !r.payee, text) }
})
test('a self transfer pays your own UPI ID', () => {
  assert.equal(selfTransferQuery({ upiId: 'priya@oksbi', name: 'Priya & Co', amountPaise: 500000 }), 'pa=priya@oksbi&pn=Priya%20%26%20Co&tn=Self%20transfer&am=5000.00&cu=INR')
})
