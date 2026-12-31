import mongoose from 'mongoose'

const { Schema } = mongoose
const { ObjectId } = Schema.Types
const paise = (extra = {}) => ({ type: Number, required: true, validate: Number.isSafeInteger, ...extra })
const owner = { type: ObjectId, required: true }
const options = { timestamps: true, strict: 'throw' }
const define = (name, fields, indexes = [], opts = {}) => {
  const schema = new Schema(fields, { ...options, ...opts })
  for (const [keys, settings] of indexes) schema.index(keys, settings)
  return mongoose.model(name, schema)
}
const idempotent = { idempotencyKey: String, requestHash: String }
const idempotencyIndex = [{ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }]

export const User = define('User', {
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  timezone: { type: String, required: true },
  currency: { type: String, required: true },
  paydayDay: { type: Number, default: null },
  theme: { type: String, enum: ['system', 'light', 'dark'], default: 'system' },
  hideAmounts: { type: Boolean, default: false },
  largeAmounts: { type: Boolean, default: false },
  onboardedAt: { type: Date, default: null }
})

export const Session = define('Session', {
  tokenHash: { type: String, required: true, unique: true },
  userId: { ...owner, index: true },
  csrfToken: { type: String, required: true },
  expiresAt: { type: Date, required: true }
}, [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]])

export const Throttle = define('Throttle', {
  _id: String, count: { type: Number, default: 0 }, expiresAt: Date
}, [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]])

export const Lock = define('Lock', { _id: ObjectId, token: String, expiresAt: Date }, [], { timestamps: false })

export const Account = define('Account', {
  userId: owner,
  name: { type: String, required: true },
  type: { type: String, enum: ['cash', 'savings', 'credit'], required: true },
  openingPaise: paise(),
  creditLimitPaise: { type: Number, default: null },
  upiId: { type: String, default: null },
  otherUpiIds: { type: [String], default: [] },
  archived: { type: Boolean, default: false },
  ...idempotent
}, [[{ userId: 1, archived: 1 }], idempotencyIndex])

export const Statement = define('Statement', {
  userId: owner, accountId: owner,
  statementDate: { type: String, required: true },
  dueDate: { type: String, required: true },
  balancePaise: paise({ min: 0 }),
  minimumDuePaise: paise({ min: 0 })
}, [[{ userId: 1, accountId: 1, statementDate: -1 }, { unique: true }]])

export const Category = define('Category', {
  userId: owner,
  kind: { type: String, enum: ['expense', 'income'], required: true },
  name: { type: String, required: true },
  nameKey: { type: String, required: true },
  icon: { type: String, required: true },
  archived: { type: Boolean, default: false }
}, [[{ userId: 1, kind: 1, nameKey: 1 }, { unique: true }]])

export const Transaction = define('Transaction', {
  userId: owner,
  type: { type: String, enum: ['expense', 'income', 'refund', 'transfer', 'repayment', 'payback'], required: true },
  amountPaise: paise({ min: 1 }),
  occurredAt: { type: Date, required: true },
  localDate: { type: String, required: true },
  accountId: owner,
  toAccountId: { type: ObjectId, default: null },
  categoryId: { type: ObjectId, default: null },
  merchant: { type: String, default: '' },
  note: { type: String, default: '' },
  method: { type: String, enum: ['upi', 'card', 'cash', 'bank', 'other'], default: 'other' },
  upiId: { type: String, default: null },
  refundOfId: { type: ObjectId, default: null },
  occurrenceId: { type: ObjectId, default: null },
  sharedPaise: paise({ min: 0, required: false, default: 0 }),
  shares: [{ name: { type: String, required: true }, amountPaise: paise({ min: 1 }) }],
  shareOfId: { type: ObjectId, default: null },
  shareId: { type: ObjectId, default: null },
  effects: [{ _id: false, accountId: owner, deltaPaise: paise() }],
  version: { type: Number, default: 1 },
  ...idempotent
}, [
  [{ userId: 1, localDate: -1, occurredAt: -1, _id: -1 }],
  [{ userId: 1, 'effects.accountId': 1, localDate: -1 }],
  [{ userId: 1, categoryId: 1, localDate: -1 }],
  [{ userId: 1, occurrenceId: 1 }],
  [{ userId: 1, refundOfId: 1 }],
  [{ userId: 1, shareOfId: 1 }],
  [{ userId: 1, sharedPaise: 1 }],
  idempotencyIndex
])

export const Budget = define('Budget', {
  userId: owner, categoryId: owner, month: { type: String, required: true }, limitPaise: paise({ min: 1 })
}, [[{ userId: 1, month: 1, categoryId: 1 }, { unique: true }]])

export const Commitment = define('Commitment', {
  userId: owner,
  name: { type: String, required: true },
  kind: { type: String, enum: ['salary', 'rent', 'family', 'subscription', 'emi', 'other'], required: true },
  amountPaise: paise({ min: 1 }),
  categoryId: owner, accountId: owner,
  dayOfMonth: { type: Number, min: 1, max: 31, required: true },
  firstMonth: { type: String, required: true },
  intervalMonths: { type: Number, enum: [1, 3, 6, 12], default: 1 },
  instalments: { type: Number, default: null },
  note: { type: String, default: '' },
  stoppedOn: { type: String, default: null },
  ...idempotent
}, [[{ userId: 1, stoppedOn: 1 }], idempotencyIndex])

// The unique key makes a scheduled occurrence impossible to generate twice.
export const Occurrence = define('Occurrence', {
  userId: owner, commitmentId: owner,
  period: { type: String, required: true },
  number: { type: Number, required: true },
  dueDate: { type: String, required: true },
  amountPaise: paise({ min: 1 }),
  adjusted: { type: Boolean, default: false },
  skipped: { type: Boolean, default: false }
}, [[{ commitmentId: 1, period: 1 }, { unique: true }], [{ userId: 1, dueDate: 1 }]])

// Entries are embedded so a goal and its reservations always change together.
export const Goal = define('Goal', {
  userId: owner,
  name: { type: String, required: true },
  targetPaise: paise({ min: 1 }),
  targetDate: { type: String, default: null },
  note: { type: String, default: '' },
  picture: { type: String, default: 'target' },
  colour: { type: Number, default: null }, // null keeps the colour given by its place in the list
  entries: [{
    kind: { type: String, enum: ['contribution', 'withdrawal'], required: true },
    amountPaise: paise({ min: 1 }), accountId: owner,
    date: { type: String, required: true }, note: { type: String, default: '' }, ...idempotent
  }],
  ...idempotent
}, [[{ userId: 1, createdAt: 1 }], idempotencyIndex])

export const models = [User, Session, Throttle, Lock, Account, Statement, Category, Transaction, Budget, Commitment, Occurrence, Goal]
export const ensureIndexes = () => Promise.all(models.map(model => model.init()))
