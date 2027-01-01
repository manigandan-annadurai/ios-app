# Plan: the app for many users, on Supabase

Updated 31 December 2026. Stages 1 and 2 are written and run on the Supabase project (Free, Mumbai), tested there with made-up people. The app runs in a browser. Still open: an email sender so that emails carry a code, and the iPhone and Android builds, which both "done when" checks below need. Prices, limits and store rules were looked up that day and can change. This replaces the earlier MongoDB plan.

## In short

- A second, online edition of the phone app with sign-in. Your present offline app stays as it is, with its data.
- Supabase holds the accounts and the data, in its Mumbai region.
- The money rules stay in one place and are shared by both editions.
- Made-up data only until the checks in Stage 4 are done.

## The name

**Chosen: Semippom** (சேமிப்போம், "let's save"), with the logo in `online/brand`. It was called Kaasu Kanakku for a day, and the Supabase project still is. On 31 December 2026 Apple's store in India and Google Play India showed no app with this name, and `.com` and `.app` had no registration on record. The trademark register was not searched. The names below were looked at first.

A name is protected by trademark, not copyright. On 31 December 2026 these had no matching app in Apple's stores (India, US, UK) or in Google Play India, a web search found no business using them, and `.com`, `.app` and `.in` had no registration on record.

| Name | Idea | Note |
|---|---|---|
| **Kaasora** (first suggestion) | From "kaasu", money in Tamil | "Kaasa" is a health technology brand, so ask about it |
| Dhanelo | From "dhan", wealth | Nothing similar found except village names |
| Rupelio | From "rupee" | "Rupelik" is on record in India's trademark register, in class 14 (jewellery) |

This was not a trademark search. Before publishing, search the Indian register (classes 9, 36 and 42) or ask a trademark agent. MG Wallet is weaker: MG is a well-known car brand, and "Wallet" can make a store treat it as a payment app.

## How it fits together

| Part | What does it |
|---|---|
| Sign up, sign in, codes, new password | Supabase Auth. It stores the passwords, we never see them |
| Data | A Supabase Postgres database. Every record carries its owner |
| Money rules | One Supabase Edge Function that runs the rules the phone app uses today |
| Receipt photos | Supabase Storage, in a private folder for each person |
| Reminders, widget, Scan & Pay, Face ID | Stay on the phone |

Safety rules:

- The database itself refuses to show or change another person's records (row level security). The function works as the signed-in person, not as an administrator.
- The app holds only the public key. The secret key never goes into the app or the project, because the GitHub project is public.
- The phone keeps the sign-in in the iPhone Keychain or Android Keystore.
- Notes, amounts and emails are never written to logs.

## Stages

**Stage 1. Database and sign-in**
- Tables, owner rules, and tests in which one made-up person tries to read, change and delete another's records.
- The pages in the design pictures: sign in, create account, confirm email, forgot password, new password.
- Sign out, sign out everywhere, and delete my account.
- *Done when* you can register and sign in on your phone, and every cross-person test is refused.

**Stage 2. The money screens online**
- Move the data code to Postgres and run the present data checks against it. Offline and online must give the same figures.
- The iPhone and Android apps, which keep the sign-in in the phone's safe storage.
- *Done when* one account shows the same figures on iPhone and Android.

**Stage 3. The rest**
- Receipt photos, reminders and widget, Face ID, clear messages without internet. Built in Semippom 1.2.
- Move my data: bring a backup file from the offline app into an account. This waits until the online database has backups.
- The web version moves to the same database. Until then it keeps MongoDB.

**Stage 4. Small test group**
- Turn "Confirm email" on again (it is off since 31 December 2026, for testing), with an email sender of our own.
- A limit on how many requests one person can send.
- Privacy policy, terms, support email, daily backups restored once as a test, and a security check by someone else.
- 5 to 10 people you know first. A new personal Google account needs 12 testers for 14 days in a row before it can publish.

**Stage 5. Open to everyone**
- Store pages and forms, then release to a small share of people first.

## What I need from you

1. The name: done.
2. A Supabase account that you create. Then make a project: region **South Asia (Mumbai)**, which cannot be changed later. Keep the database password in your password manager and do not send it in chat.
3. Before anyone else can register: an email sending service and, for that, a web address. Supabase's own test sender only reaches members of your Supabase team, at 2 emails an hour.
4. Before Stage 4: who publishes the app. Google asks for an organization account for some finance apps. Ask both stores.

`CLAUDE.md` says MongoDB, Argon2id and no deployment. This plan, approved on 31 December 2026, changes that for a test project with made-up data only. Supabase stores passwords with bcrypt, which is also a safe method.

## Limits and cost

| | Free | Pro |
|---|---|---|
| Price | $0 | From $25 a month |
| People active in a month | 50,000 | 100,000 |
| Database | 500 MB | See the pricing page |
| Photos | 1 GB | See the pricing page |
| Backups | None | Daily, kept 7 days |
| Without use | Paused after 1 week | Never paused |

Free is enough for Stages 1 to 3. **Real people's money records need Pro, because Free has no backups.** Also: Apple $99 a year, Google Play about $25 once (not confirmed), and quotes for the web address, email service, legal advice and security check.

## Main risks

| Risk | What reduces it |
|---|---|
| Supabase is unreachable in India. A government order blocked it from 24 February to 3 March 2026 | Your own web address in front of it, clear messages in the app, and a regular copy of the data kept elsewhere |
| A data leak | Owner rules in the database, tests for each table, an outside check |
| Lost data | Pro backups, restored once as a test |
| The two editions drift apart | Shared screens and rules, and one set of checks for both |
| A store refuses the app | Ask about the account type before Stage 3 |

## Sources

[Supabase pricing](https://supabase.com/pricing), [regions](https://supabase.com/docs/guides/platform/regions), [email sending](https://supabase.com/docs/guides/auth/auth-smtp), [functions and Postgres](https://supabase.com/docs/guides/functions/connect-to-postgres), [the block in India](https://supabase.com/blog/navigating-regional-network-blocks), [Google Play testing rules](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [Google Play account types](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en), [Apple Developer Program](https://developer.apple.com/programs/)
