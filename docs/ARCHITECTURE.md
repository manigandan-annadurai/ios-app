# Architecture

## Plan

1. Domain core: dates, money, availability, recurrence as pure functions with unit tests.
2. Auth, accounts and transactions through to a live overview.
3. Budgets, commitments and occurrences, card statements, goals, reports, CSV, settings.
4. Client by feature on one small design system.
5. Integration tests, Playwright, layout checks at 390, 768 and 1440px, production build.

## Server

`routes` parse and authorise, `validation` holds strict Zod schemas (unknown keys are rejected), `services` hold the rules, `domain` holds pure calculations, `models` hold schemas and indexes.

### Ledger

- Money is integer paise. Account balances are never stored.
- One transaction document is one event. It embeds its account effects, so a transfer (`-x`, `+x`) is written, edited or deleted atomically without a multi-document transaction.
- Balance = opening amount + sum of effects. A credit card holds a negative balance, and outstanding is that balance negated.
- Net spending = expenses - refunds. Transfers and repayments never count.
- A split expense lists what other people owe (`shares`). The full amount leaves the account, and only the rest counts as spending and towards budgets. A `payback` transaction points at one share, raises the account and is neither income nor spending. What people owe is never part of the available figure.
- Liquid accounts are cash and savings.

### Scheduled versus posted

Commitments generate `Occurrence` documents, unique on `commitment + period`. Occurrences never move money. A posted transaction may point at one occurrence, and the paid amount is derived from those transactions.

### Available until payday

`liquid - reserved in goals - unpaid commitments due before next payday - card statement dues before next payday`

- Arrears are included. The next payday is always after today.
- Only the latest statement of a card counts, less repayments dated on or after the statement date. Refunds do not reduce the statement due.
- A commitment paid from a credit card is left out, because it reaches cash through that card's statement.
- Unbilled card spending, unused credit and future salary are left out.

### Concurrency and retries

Balance-sensitive writes run under a per-user lease lock stored in MongoDB, so checks such as "do not pay more than remains" hold across concurrent requests and several API processes. Creates accept an `Idempotency-Key`, stored on the document under a unique index. Edits carry a `version` and fail with 409 if stale.

**Topology:** a standalone MongoDB is enough. No replica set is required.

### Security

Argon2id, opaque session tokens (only a SHA-256 hash is stored, with a TTL index), HttpOnly SameSite=Lax cookies (Secure in production), same-origin check plus a per-session CSRF token, throttled sign-in and owner-scoped queries throughout.

## Client

`features/*` own pages, forms and queries. `components` is the design system. `lib` holds API, money and date helpers. Tokens live in `styles/index.css`; the product name lives in `src/config/brand.js`.

## iOS app

`mobile` is an Ionic shell around the web screens, with the server replaced by a SQLite ledger on the phone.

- `server/src/domain` holds every calculation and is shared. Only storage differs: Mongoose on the server, SQL in `mobile/src/local`.
- Requests run one at a time, each in one SQLite transaction, which replaces the server's lease lock.
- There is one person per phone, so there is no sign-in, session or owner id.
- `server/tests/finance-suite.js` runs against both, so the two cannot drift apart unnoticed.
- Ionic keeps earlier pages alive. Shared screens must not assume they remount on navigation.
- The lock, widget and small settings are native Swift in `mobile/ios/App`, reached through the `Ledgerly` plugin. `mobile/src/device/plan.js` decides what to remind about and what the widget shows.
- `mobile/src/pay` holds Scan & Pay. `upi.js` reads a code and builds what Google Pay receives. A payment waiting for its answer is kept on the phone (`kept.js`; Semippom puts `online/src/device/kept.js` in its place, which keeps it encrypted and with its owner), and becomes an ordinary expense with the usual idempotency key.
- Schema updates run with foreign keys off, as SQLite requires for rebuilding a table, and every reference is checked before the update is committed.
- A new phone database holds the placeholder name `Me`. `client/src/lib/person.js` treats it as "not given yet", so setup or Overview asks for one.
- Animations are CSS classes in `client/src/styles/index.css` (`stagger`, `grow`, `reveal`, `pop`). One rule there switches them off for Reduce Motion.
