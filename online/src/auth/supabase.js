import { createClient } from '@supabase/supabase-js'
import { native, SIGN_IN, vault } from '../device/native.js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env
export const publicKey = key
export const ledgerUrl = `${url}/functions/v1/ledger`
export const connected = Boolean(url && key)
// An email can hold a link instead of a code. The link opens the app with the sign-in in the address, which Supabase then removes.
export const openedToReset = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery'
// In a browser the sign-in lives in memory only, so closing the page ends it. The phone apps keep it in the
// iPhone Keychain or Android Keystore. It is never written to localStorage.
export const supabase = connected ? createClient(url, key, { auth: { flowType: 'implicit', ...(native ? { persistSession: true, storage: vault, storageKey: SIGN_IN, detectSessionInUrl: false } : { persistSession: false, detectSessionInUrl: true }) } }) : null
