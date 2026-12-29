import { clock } from '../config.js'
import { ONBOARDING_CATEGORY } from '../domain/categories.js'
import { addMonths, dateInMonth, monthOf } from '../domain/dates.js'
import { conflict } from '../http/errors.js'
import { Account, Category, Commitment, Occurrence, User } from '../models/index.js'
import { ensureOccurrences } from './commitments.js'
import { withUserLock } from './lock.js'
import { todayFor } from './transactions.js'

export const updateSettings = (userId, input) => User.findByIdAndUpdate(userId, input, { returnDocument: 'after' }).lean()

export const completeOnboarding = (user, input) => withUserLock(user._id, async () => {
  const userId = user._id
  if ((await User.findById(userId).lean()).onboardedAt) throw conflict('Setup is already complete.', 'onboarded')
  // An interrupted attempt may have left rows behind. Nothing else can exist before setup finishes.
  await Promise.all([Account, Commitment, Occurrence].map(M => M.deleteMany({ userId })))
  const accounts = await Account.insertMany(input.accounts.map(a => ({ ...a, userId })))
  const categories = await Category.find({ userId, kind: 'expense' }).lean()
  const today = todayFor(user)
  const month = monthOf(today)
  await Commitment.insertMany(input.commitments.map(({ accountIndex, ...c }) => ({
    ...c, userId, accountId: accounts[accountIndex]._id, categoryId: (categories.find(x => x.nameKey === ONBOARDING_CATEGORY[c.kind]) ?? categories[0])._id,
    // A day that has already passed starts next month, so a new user never begins with a false arrear.
    firstMonth: dateInMonth(month, c.dayOfMonth) < today ? addMonths(month, 1) : month
  })))
  await ensureOccurrences(userId, today)
  return User.findByIdAndUpdate(userId, { paydayDay: input.paydayDay, onboardedAt: clock.now() }, { returnDocument: 'after' }).lean()
})
