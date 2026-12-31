import { z } from 'zod'
import { isDate, isMonth } from '../domain/dates.js'
import { GOAL_COLOURS, GOAL_PICTURES } from '../domain/goals.js'
import { MAX_AMOUNT } from '../domain/money.js'
import { isUpiId, upiIdsOf } from '../domain/upi.js'

const object = shape => z.strictObject(shape)
const text = (label, max) => z.string(`${label} is required.`).trim().min(1, `${label} is required.`).max(max, `${label} can have up to ${max} characters.`)
const optionalText = max => z.string().trim().max(max, `Use up to ${max} characters.`).default('')
const id = label => z.string(`Choose ${label}.`).regex(/^[a-f\d]{24}$/i, `Choose ${label}.`)
const whole = z.number('Enter an amount.').int('Use at most two decimal places.')
const positive = whole.min(1, 'Enter an amount above ₹0.').max(MAX_AMOUNT, 'That amount is too large.')
const nonNegative = whole.min(0, 'The amount cannot be negative.').max(MAX_AMOUNT, 'That amount is too large.')
const signed = whole.min(-MAX_AMOUNT, 'That amount is too large.').max(MAX_AMOUNT, 'That amount is too large.')
const date = z.string('Choose a date.').refine(isDate, 'Choose a valid date.')
const month = z.string('Choose a month.').refine(isMonth, 'Choose a valid month.')
const day = z.number('Choose a day.').int().min(1, 'Choose a day from 1 to 31.').max(31, 'Choose a day from 1 to 31.')
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a valid time.')
const METHODS = ['upi', 'card', 'cash', 'bank', 'other']
const TYPES = ['expense', 'income', 'refund', 'transfer', 'repayment', 'payback']

const email = z.string('Enter your email.').trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'))
export const register = object({
  name: text('Name', 80), email,
  password: z.string('Enter a password.').min(10, 'Use at least 10 characters.').max(128, 'Use up to 128 characters.')
})
export const login = object({ email, password: z.string('Enter your password.').min(1, 'Enter your password.').max(128) })
export const settings = object({
  name: text('Name', 80), paydayDay: day.nullable(), theme: z.enum(['system', 'light', 'dark']), hideAmounts: z.boolean(), largeAmounts: z.boolean()
}).partial()

const upiId = z.string().trim().max(320, 'That UPI ID is too long.').refine(isUpiId, 'Enter a UPI ID such as name@okbank.')
const accountShape = {
  name: text('Account name', 60), type: z.enum(['cash', 'savings', 'credit'], 'Choose an account type.'),
  openingPaise: signed, creditLimitPaise: positive.nullable().default(null),
  // Left out means unchanged, so a form that does not show it cannot clear it.
  upiId: upiId.nullable().optional(), otherUpiIds: z.array(upiId).max(9, 'Add up to 10 UPI IDs to a bank.').optional()
}
const accountRules = (value, ctx) => {
  if (value.type === 'credit' && !value.creditLimitPaise) ctx.addIssue({ code: 'custom', path: ['creditLimitPaise'], message: 'Enter the credit limit.' })
  if (value.type !== 'credit' && value.creditLimitPaise) ctx.addIssue({ code: 'custom', path: ['creditLimitPaise'], message: 'Only credit cards have a limit.' })
  if (value.type !== 'savings' && upiIdsOf(value).length) ctx.addIssue({ code: 'custom', path: ['upiId'], message: 'Only bank accounts have a UPI ID.' })
  if (value.otherUpiIds?.length && !value.upiId) ctx.addIssue({ code: 'custom', path: ['upiId'], message: 'Choose the main UPI ID.' })
  if (new Set(upiIdsOf(value).map(x => x.toLowerCase())).size < upiIdsOf(value).length) ctx.addIssue({ code: 'custom', path: ['otherUpiIds'], message: 'This UPI ID is already added.' })
}
export const account = object(accountShape).superRefine(accountRules)
export const accountUpdate = object({ ...accountShape, archived: z.boolean().default(false) }).superRefine(accountRules)

export const statement = object({ statementDate: date, dueDate: date, balancePaise: nonNegative, minimumDuePaise: nonNegative })
  .superRefine((v, ctx) => {
    if (v.dueDate < v.statementDate) ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'The due date must be on or after the statement date.' })
    if (v.minimumDuePaise > v.balancePaise) ctx.addIssue({ code: 'custom', path: ['minimumDuePaise'], message: 'The minimum due cannot exceed the statement balance.' })
  })

const icon = z.string().regex(/^[a-z-]{1,30}$/).default('tag')
export const category = object({ name: text('Category name', 40), kind: z.enum(['expense', 'income']), icon })
export const categoryUpdate = object({ name: text('Category name', 40), icon, archived: z.boolean() }).partial()

const transactionShape = {
  type: z.enum(TYPES), amountPaise: positive, date, time: time.optional(), accountId: id('an account'),
  toAccountId: id('a destination account').nullable().default(null), categoryId: id('a category').nullable().default(null),
  merchant: optionalText(80), note: optionalText(500), method: z.enum(METHODS).default('other'), upiId: upiId.nullable().optional(),
  refundOfId: id('the original expense').nullable().default(null),
  shares: z.array(object({ id: id('a person').optional(), name: text('Name', 60), amountPaise: positive })).max(20, 'Split with up to 20 people.').default([]),
  shareOfId: id('the shared expense').nullable().default(null), shareId: id('who paid you back').nullable().default(null)
}
const transactionRules = (v, ctx) => {
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message })
  const moves = v.type === 'transfer' || v.type === 'repayment'
  if (moves && !v.toAccountId) issue('toAccountId', v.type === 'repayment' ? 'Choose the card to repay.' : 'Choose a destination account.')
  if (moves && v.toAccountId === v.accountId) issue('toAccountId', 'Choose two different accounts.')
  if (moves && v.categoryId) issue('categoryId', 'Movements between accounts have no category.')
  const payback = v.type === 'payback'
  if (payback && v.categoryId) issue('categoryId', 'Money paid back has no category.')
  if (payback && !(v.shareOfId && v.shareId)) issue('shareId', 'Choose who paid you back.')
  if (!payback && (v.shareOfId || v.shareId)) issue('shareId', 'Only money paid back links to a shared expense.')
  if (v.shares.length && v.type !== 'expense') issue('shares', 'Only expenses can be split.')
  if (v.shares.reduce((n, s) => n + s.amountPaise, 0) > v.amountPaise) issue('shares', 'The shares add up to more than you paid.')
  if (new Set(v.shares.map(s => s.name.toLowerCase())).size < v.shares.length) issue('shares', 'Add each person once.')
  if (!moves && v.toAccountId) issue('toAccountId', 'Only movements have a destination account.')
  if (!moves && !payback && !v.categoryId) issue('categoryId', 'Choose a category.')
  if (v.type !== 'refund' && v.refundOfId) issue('refundOfId', 'Only refunds link to an expense.')
}
export const transaction = object(transactionShape).superRefine(transactionRules)
export const transactionUpdate = object({ ...transactionShape, version: z.number().int().min(1) }).superRefine(transactionRules)

const list = schema => z.preprocess(v => typeof v === 'string' ? v.split(',').filter(Boolean) : v, z.array(schema).max(20))
const filterShape = {
  q: z.string().trim().max(80).optional(), types: list(z.enum(TYPES)).optional(), accountId: id('an account').optional(),
  categoryId: id('a category').optional(), method: z.enum(METHODS).optional(), from: date.optional(), to: date.optional()
}
const range = [v => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: 'The end date must be on or after the start date.' }]
export const exportFilters = object(filterShape).refine(...range)
export const transactionFilters = object({
  ...filterShape, page: z.coerce.number().int().min(1).max(100_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25)
}).refine(...range)

export const monthQuery = object({ month: month.optional() })
export const reportQuery = object({ month: month.optional(), months: z.coerce.number().int().pipe(z.union([z.literal(3), z.literal(6), z.literal(12)])).default(6) })
export const budget = object({ month, categoryId: id('a category'), limitPaise: positive })
export const budgetCopy = object({ month })

const commitmentShape = {
  name: text('Name', 60), kind: z.enum(['salary', 'rent', 'family', 'subscription', 'emi', 'other'], 'Choose a kind.'),
  amountPaise: positive, categoryId: id('a category'), accountId: id('an account'), dayOfMonth: day, firstMonth: month,
  intervalMonths: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)], 'Choose how often it repeats.').default(1),
  instalments: z.number('Enter the number of instalments.').int().min(1, 'Enter at least 1 instalment.').max(600, 'Use up to 600 instalments.').nullable().default(null),
  note: optionalText(300)
}
export const commitment = object(commitmentShape).superRefine((v, ctx) => {
  if (v.kind === 'emi' && !v.instalments) ctx.addIssue({ code: 'custom', path: ['instalments'], message: 'Enter how many instalments remain from the first month.' })
})
export const occurrenceUpdate = object({ amountPaise: positive, skipped: z.boolean() }).partial()
export const payment = z.union([
  object({ transactionId: id('a transaction') }),
  object({ amountPaise: positive, accountId: id('an account'), date, method: z.enum(METHODS).default('other'), note: optionalText(500) })
], 'Enter the payment details.')

export const goal = object({
  name: text('Goal name', 60), targetPaise: positive, targetDate: date.nullable().default(null), note: optionalText(300),
  // Left out means unchanged.
  picture: z.enum(GOAL_PICTURES, 'Choose a picture.').optional(), colour: z.number('Choose a colour.').int().min(1).max(GOAL_COLOURS).nullable().optional()
})
export const goalEntry = object({ kind: z.enum(['contribution', 'withdrawal']), amountPaise: positive, accountId: id('an account'), date, note: optionalText(200) })

export const onboarding = object({
  paydayDay: day.nullable(),
  accounts: z.array(account).min(1, 'Add at least one account.').max(20),
  commitments: z.array(object({
    name: text('Name', 60), kind: z.enum(['rent', 'family', 'subscription', 'other']), amountPaise: positive, dayOfMonth: day,
    accountIndex: z.number().int().min(0)
  })).max(20).default([])
}).superRefine((v, ctx) => v.commitments.forEach((c, i) => {
  if (c.accountIndex >= v.accounts.length) ctx.addIssue({ code: 'custom', path: ['commitments', i, 'accountIndex'], message: 'Choose an account.' })
}))
