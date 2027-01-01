import { api } from '@app/lib/api.js'
import { ApiError } from '@app/lib/request.js'
import { native, PAYMENT, vault } from '../device/native.js'
import { supabase } from './supabase.js'

const WAIT = 'Too many tries. Wait a few minutes, then try again.'
const MESSAGES = {
  invalid_credentials: 'The email or password is not correct.',
  user_already_exists: 'This email already has an account. Sign in instead.', email_exists: 'This email already has an account. Sign in instead.',
  otp_expired: 'That code is not right, or it is too old. Check it, or send a new one.',
  weak_password: 'This password is too easy to guess. Try a short sentence.',
  same_password: 'This is your old password. Choose a new one.',
  email_address_invalid: 'This email address cannot be used.',
  email_address_not_authorized: 'Emails cannot be sent to this address yet.',
  signup_disabled: 'New accounts are closed at the moment.',
  over_request_rate_limit: WAIT, over_email_send_rate_limit: WAIT
}
// Supabase answers with an error instead of throwing it. Its own words are for developers, so people get ours.
async function ask(work) {
  const { data, error } = await Promise.resolve(work).catch(() => ({ error: { status: 0 } }))
  if (!error) return data
  const message = MESSAGES[error.code] ?? (error.status === 429 ? WAIT : error.status ? 'Something went wrong. Try again.' : navigator.onLine ? 'The server is not reachable. Try again.' : 'You are offline. Reconnect and try again.')
  throw new ApiError(message, { status: error.status, code: error.code })
}
const auth = () => supabase.auth
export const signIn = ({ email, password }) => ask(auth().signInWithPassword({ email, password }))
// Answers whether the email still has to be confirmed, which is a setting of the Supabase project ("Confirm email").
// Without it the person is signed in at once, and an address that already has an account can only be refused.
export const register = async ({ name, email, password }) => ({ confirm: !(await ask(auth().signUp({ email, password, options: { data: { name } } }))).session })
export const resendCode = email => ask(auth().resend({ type: 'signup', email }))
export const confirmEmail = (email, token) => ask(auth().verifyOtp({ email, token, type: 'email' }))
export const forgot = ({ email }) => ask(auth().resetPasswordForEmail(email))
export const confirmReset = (email, token) => ask(auth().verifyOtp({ email, token, type: 'recovery' }))
export async function choosePassword(password) {
  await ask(auth().updateUser({ password }))
  await ask(auth().signOut({ scope: 'others' }))
}
// A payment that still waits for an answer does not stay on the phone after its owner leaves.
const left = () => native && vault.removeItem(PAYMENT)
// Without internet this device is still signed out. Only the server does not hear of it.
export const signOut = () => ask(auth().signOut({ scope: 'local' })).catch(err => { if (err.status) throw err }).then(left)
export const signOutEverywhere = () => ask(auth().signOut({ scope: 'global' })).then(left)
export async function deleteAccount({ email, password }) {
  await signIn({ email, password }).catch(err => { throw err.code === 'invalid_credentials' ? new ApiError('The password is not correct.', err) : err })
  await api.delete('/receipts') // files do not go by themselves with the account
  await ask(supabase.rpc('delete_my_account'))
  await signOut().catch(() => {}) // the account is gone, so there is nothing left on the server to sign out of
}
