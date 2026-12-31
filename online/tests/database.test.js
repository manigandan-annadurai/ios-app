// Runs the real migration in a small Postgres inside this test. Supabase's own parts (the two roles and the sign-in table)
// are stood in for below, so a real Supabase project still has to be checked once after the migration is applied there.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { before, test } from 'node:test'
import { MIGRATIONS } from '../../mobile/src/local/schema.js'
import { openPostgres } from './postgres.js'

const PRIYA = '11111111-1111-4111-8111-111111111111', ARUN = '22222222-2222-4222-8222-222222222222'
// One of everything, with the references a real ledger has.
const RECORDS = {
  accounts: { id: 'a1', name: 'Bank', type: 'savings', openingPaise: 5000000, createdAt: 'x' },
  categories: { id: 'c1', kind: 'expense', name: 'Food', nameKey: 'food', icon: 'food' },
  statements: { id: 's1', accountId: 'a1', statementDate: '2026-12-01', dueDate: '2026-12-20', balancePaise: 100, minimumDuePaise: 10 },
  commitments: { id: 'm1', name: 'Rent', kind: 'rent', amountPaise: 100, categoryId: 'c1', accountId: 'a1', dayOfMonth: 1, firstMonth: '2026-12', intervalMonths: 1 },
  occurrences: { id: 'o1', commitmentId: 'm1', period: '2026-12', number: 1, dueDate: '2026-12-01', amountPaise: 100 },
  transactions: { id: 't1', type: 'expense', amountPaise: 25000, occurredAt: 'x', localDate: '2026-12-30', accountId: 'a1', categoryId: 'c1', method: 'upi', createdAt: 'x', idempotencyKey: 'k' },
  budgets: { id: 'b1', month: '2026-12', categoryId: 'c1', limitPaise: 100 },
  goals: { id: 'g1', name: 'Trip', targetPaise: 100, createdAt: 'x' },
  goal_entries: { id: 'e1', goalId: 'g1', kind: 'contribution', amountPaise: 100, accountId: 'a1', date: '2026-12-30' }
}
let db, tables
const insert = (tx, table, row) => tx.query(`insert into ledger.${table} (${Object.keys(row).map(k => `"${k}"`)}) values (${Object.keys(row).map((_, i) => `$${i + 1}`)})`, Object.values(row))
const as = (person, work, { role = 'authenticated', amr = [] } = {}) => db.transaction(async tx => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [person ? JSON.stringify({ sub: person, amr }) : ''])
  await tx.exec(`set local role ${role}`)
  return work(tx)
})
const refused = (promise, code) => assert.rejects(promise, err => { assert.equal(err.code, code, err.message); return true })
const now = () => Math.floor(Date.now() / 1000)
const DENIED = '42501', NO_SUCH = '23503', TAKEN = '23505'

before(async () => {
  db = await openPostgres()
  tables = (await db.query(`select tablename from pg_tables where schemaname = 'ledger' order by 1`)).rows.map(r => r.tablename)
  for (const [id, name] of [[PRIYA, '  Priya '], [ARUN, 'Arun']]) {
    await db.query('insert into auth.users values ($1, $2, $3)', [id, `${name.trim().toLowerCase()}@example.com`, { name }])
    await as(id, async tx => { for (const [table, row] of Object.entries(RECORDS)) await insert(tx, table, row) })
  }
})

test('these tests cover every table', () => assert.deepEqual(tables, [...Object.keys(RECORDS), 'profile'].sort()))
test('registration makes a profile with the name', async () => assert.equal((await as(PRIYA, tx => tx.query('select * from ledger.profile'))).rows[0].name, 'Priya'))

test('a person sees only their own records, in every table and in the balances', async () => {
  for (const table of [...tables, 'effects']) {
    const { rows } = await as(PRIYA, tx => tx.query(`select * from ledger.${table}`))
    assert.equal(rows.length, 1, table)
    assert.equal(rows[0].ownerId, PRIYA, table)
  }
})
test('a person cannot change or delete the records of another', async () => {
  for (const table of tables) {
    await as(ARUN, async tx => {
      assert.equal((await tx.query(`update ledger.${table} set "ownerId" = "ownerId" where "ownerId" = $1`, [PRIYA])).affectedRows, 0, table)
      assert.equal((await tx.query(`delete from ledger.${table} where "ownerId" = $1`, [PRIYA])).affectedRows, 0, table)
    })
    assert.equal((await as(PRIYA, tx => tx.query(`select * from ledger.${table}`))).rows.length, 1, table)
  }
})
test('a person cannot add a record for another, or give one away', async () => {
  for (const [table, row] of Object.entries(RECORDS)) {
    await refused(as(ARUN, tx => insert(tx, table, { ...row, id: 'new', ownerId: PRIYA })), DENIED)
    await refused(as(ARUN, tx => tx.query(`update ledger.${table} set "ownerId" = $1`, [PRIYA])), DENIED)
  }
})
test('a record cannot point at something that belongs to another', async () => {
  await as(PRIYA, tx => insert(tx, 'accounts', { ...RECORDS.accounts, id: 'only-priya' }))
  await refused(as(ARUN, tx => insert(tx, 'transactions', { ...RECORDS.transactions, id: 't2', idempotencyKey: 'k2', accountId: 'only-priya' })), NO_SUCH)
  await as(PRIYA, tx => tx.query(`delete from ledger.accounts where id = 'only-priya'`))
})
test('two people can use the same key, one person cannot use it twice', () => refused(as(PRIYA, tx => insert(tx, 'transactions', { ...RECORDS.transactions, id: 't2' })), TAKEN))
test('nobody gets in without signing in', async () => {
  for (const table of [...tables, 'effects']) await refused(as(null, tx => tx.query(`select * from ledger.${table}`), { role: 'anon' }), DENIED)
  for (const table of tables) assert.equal((await as(null, tx => tx.query(`select * from ledger.${table}`))).rows.length, 0, table)
  await refused(as(null, tx => tx.query('select public.delete_my_account()'), { role: 'anon' }), DENIED)
  await refused(as(PRIYA, tx => tx.query('select * from auth.users')), DENIED)
})
test('the columns are the same as on the phone', async () => {
  const phone = new DatabaseSync(':memory:')
  MIGRATIONS.forEach(sql => phone.exec(sql))
  for (const table of [...tables, 'effects']) {
    const here = (await db.query(`select column_name as name from information_schema.columns where table_schema = 'ledger' and table_name = $1`, [table])).rows.map(c => c.name)
    const there = phone.prepare(`select name from pragma_table_info('${table}')`).all().map(c => c.name)
    assert.deepEqual(here.filter(c => c !== 'ownerId').sort(), there.filter(c => !(table === 'profile' && c === 'id')).sort(), table)
  }
})
test('deleting an account needs the password again, and leaves nothing of that person behind', async () => {
  const remove = amr => as(ARUN, tx => tx.query('select public.delete_my_account()'), { amr })
  await refused(remove([]), DENIED)
  await refused(remove([{ method: 'password', timestamp: now() - 600 }]), DENIED)
  await refused(remove([{ method: 'otp', timestamp: now() }]), DENIED)
  await remove([{ method: 'password', timestamp: now() }])
  for (const table of tables) {
    assert.equal((await as(ARUN, tx => tx.query(`select * from ledger.${table}`))).rows.length, 0, table)
    assert.equal((await as(PRIYA, tx => tx.query(`select * from ledger.${table}`))).rows.length, 1, table)
  }
  assert.equal((await db.query('select * from auth.users')).rows.length, 1)
})
