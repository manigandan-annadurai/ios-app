export const isUpiId = text => /^[a-z0-9._-]{2,255}@[a-z][a-z0-9.-]{1,63}$/i.test(text)
