// Opt-in demo data: npm run seed:demo [-- --reset]
// Everything here is fictional. It goes through the same services as the app, so the ledger rules apply.
import 'dotenv/config'
import mongoose from 'mongoose'
import { config } from '../src/config.js'
import { addDays, addMonths, dateInMonth, dayOf, monthOf } from '../src/domain/dates.js'
import { ensureIndexes, models, User } from '../src/models/index.js'
import * as accounts from '../src/services/accounts.js'
import { register } from '../src/services/auth.js'
import { copyBudgets, saveBudget } from '../src/services/budgets.js'
import { listCategories } from '../src/services/categories.js'
import * as commitments from '../src/services/commitments.js'
import * as goals from '../src/services/goals.js'
import { createTransaction, todayFor } from '../src/services/transactions.js'

const EMAIL = process.env.DEMO_EMAIL || 'demo@ledgerly.example'
const PASSWORD = process.env.DEMO_PASSWORD || 'demo-ledger-local'
const R = rupees => Math.round(rupees * 100)
if (config.production) { console.error('The demo seed does not run in production.'); process.exit(1) }

let state = 20260704
const random = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296 }
const pick = list => list[Math.floor(random() * list.length)]
const between = (low, high) => Math.round(low + random() * (high - low))

async function seed() {
  await register({ name: 'Asha Menon', email: EMAIL, password: PASSWORD }, 'seed')
  const user = await User.findOneAndUpdate({ email: EMAIL }, { paydayDay: 1, onboardedAt: new Date() }, { returnDocument: 'after' }).lean()
  const id = user._id
  const today = todayFor(user)
  const start = addDays(today, -89)
  const month = monthOf(today)
  const categories = await listCategories(id)
  const cat = name => String(categories.find(c => c.name === name)._id)
  const account = async (name, type, opening, limit = null) => String((await accounts.createAccount(id, { name, type, openingPaise: R(opening), creditLimitPaise: limit && R(limit) }))._id)
  const salary = await account('Salary account', 'savings', 64000)
  const reserve = await account('Rainy day savings', 'savings', 85000)
  const wallet = await account('Wallet cash', 'cash', 3200)
  const card = await account('Everyday card', 'credit', 4200, 150000)
  const post = fields => createTransaction(user, { toAccountId: null, categoryId: null, merchant: '', note: '', method: 'upi', refundOfId: null, ...fields })
  const spend = (date, time, merchant, category, rupees, accountId = salary, method = 'upi', note = '') =>
    post({ type: 'expense', date, time, merchant, categoryId: cat(category), amountPaise: R(rupees), accountId, method, note })

  const firstMonth = monthOf(addDays(start, 31 - Math.min(dayOf(start), 31))) // first month fully inside the window
  const plans = [
    ['Monthly salary', 'salary', 86000, 'Salary', salary, 1], ['Apartment rent', 'rent', 21000, 'Rent & home', salary, 5],
    ['Support for parents', 'family', 8000, 'Family', salary, 7], ['Two-wheeler EMI', 'emi', 3650, 'EMI & loans', salary, 10, 18],
    ['Home broadband', 'subscription', 799, 'Utilities', salary, 18], ['Music plan', 'subscription', 119, 'Entertainment', card, 21],
    ['Electricity', 'other', 1450, 'Utilities', salary, Math.max(1, dayOf(addDays(today, -2)))]
  ]
  for (const [name, kind, amount, category, accountId, dayOfMonth, instalments = null] of plans) {
    await commitments.createCommitment(user, { name, kind, amountPaise: R(amount), categoryId: cat(category), accountId, dayOfMonth, firstMonth, intervalMonths: 1, instalments, note: '' })
  }

  for (let date = start; date < today; date = addDays(date, 1)) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    const weekend = weekday === 0 || weekday === 6
    if (random() < 0.62) await spend(date, '13:10', pick(['Udupi Corner', 'Lunchbox Lane', 'Chaat Junction', 'Filter Coffee Co']), 'Dining', between(80, 240))
    if (!weekend && random() < 0.6) await spend(date, '09:05', pick(['City Metro', 'Auto ride', 'Local bus']), 'Transport', between(30, 160), random() < 0.3 ? wallet : salary, 'upi')
    if (weekday === 6) await spend(date, '18:30', pick(['Green Basket', 'Daily Fresh Mart']), 'Groceries', between(850, 1900), card, 'card')
    if (weekday === 0 && random() < 0.6) await spend(date, '20:15', pick(['Saffron Table', 'Coastal Kitchen']), 'Dining', between(600, 1500), card, 'card', 'Dinner with friends')
    if (random() < 0.07) await spend(date, '17:20', pick(['Cotton Street', 'Paper & Pen', 'Home Needs']), 'Shopping', between(500, 2600), card, 'card')
    if (random() < 0.035) await spend(date, '11:40', 'Neighbourhood Pharmacy', 'Health', between(180, 900))
    if (dayOf(date) === 16) await spend(date, '19:00', 'Regal Screens', 'Entertainment', between(300, 700))
    if (dayOf(date) === 3) {
      await post({ type: 'transfer', date, time: '10:00', amountPaise: R(5000), accountId: salary, toAccountId: reserve, method: 'bank', note: 'Monthly saving' })
      await post({ type: 'transfer', date, time: '10:05', amountPaise: R(1500), accountId: salary, toAccountId: wallet, method: 'bank', note: 'Cash withdrawal' })
    }
    // The card bill arrives on the 12th. Earlier ones are repaid on the 24th, before their due date.
    if (dayOf(date) === 12) {
      const { outstandingPaise } = await accounts.getAccount(id, card)
      await accounts.saveStatement(id, card, { statementDate: date, dueDate: addDays(date, 18), balancePaise: Math.max(0, outstandingPaise), minimumDuePaise: Math.max(0, Math.ceil(outstandingPaise * 0.05)) }, today)
    }
    if (dayOf(date) === 24) {
      const { statement } = await accounts.getAccount(id, card)
      if (statement?.remainingPaise > 0) {
        const part = monthOf(date) === month ? Math.floor(statement.remainingPaise / 2) : statement.remainingPaise
        await post({ type: 'repayment', date, time: '09:30', amountPaise: part, accountId: salary, toAccountId: card, method: 'bank' })
      }
    }
  }

  // Everything due so far is settled except the latest electricity bill, which stays overdue.
  const { occurrences } = await commitments.loadSchedule(user)
  const due = occurrences.filter(o => o.dueDate < today)
  const late = due.filter(o => o.name === 'Electricity').at(-1)
  for (const o of due) {
    if (o === late) continue
    await commitments.payOccurrence(user, String(o._id), { amountPaise: o.amountPaise, accountId: String(o.accountId), date: o.dueDate, method: o.viaCard ? 'card' : 'bank', note: '' })
  }
  const jacket = await spend(addDays(today, -9), '16:00', 'Cotton Street', 'Shopping', 2400, card, 'card', 'Two shirts')
  await post({ type: 'refund', date: addDays(today, -4), time: '12:00', amountPaise: R(900), accountId: card, categoryId: cat('Shopping'), merchant: 'Cotton Street', method: 'card', refundOfId: String(jacket._id), note: 'Returned one shirt' })

  for (const [name, limit] of [['Dining', 6500], ['Groceries', 6000], ['Transport', 2500], ['Shopping', 4000], ['Entertainment', 1200], ['Health', 1500]]) {
    await saveBudget(id, { month: addMonths(month, -1), categoryId: cat(name), limitPaise: R(limit) })
  }
  await copyBudgets(id, month)

  const goal = async (name, target, months, entries) => {
    const g = await goals.createGoal(user, { name, targetPaise: R(target), targetDate: dateInMonth(addMonths(month, months), 28), note: '' })
    for (const [kind, rupees, ago] of entries) await goals.addEntry(user, String(g.id ?? g._id), { kind, amountPaise: R(rupees), accountId: reserve, date: addDays(today, -ago), note: '' })
  }
  await goal('Emergency fund', 150000, 12, [['contribution', 30000, 80], ['contribution', 10000, 50], ['contribution', 10000, 20]])
  await goal('Gold purchase', 60000, 8, [['contribution', 12000, 60], ['withdrawal', 2000, 33], ['contribution', 5000, 12]])
}

let failed = false
try {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 })
  await ensureIndexes()
  const existing = await User.findOne({ email: EMAIL }).lean()
  if (existing && !process.argv.includes('--reset')) {
    console.log('The demo user already exists. Run again with -- --reset to rebuild only that user.')
  } else {
    if (existing) {
      for (const model of models.filter(m => m.schema.path('userId'))) await model.deleteMany({ userId: existing._id })
      await User.deleteOne({ _id: existing._id })
    }
    await seed()
    console.log(`Demo ready. Sign in as ${EMAIL} with the password in server/scripts/seed-demo.js or DEMO_PASSWORD.`)
  }
} catch (err) {
  failed = true
  console.error('The seed failed:', err.message)
} finally { await mongoose.disconnect() }
process.exitCode = failed ? 1 : 0
