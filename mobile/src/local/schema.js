// Each entry moves the database one version forward. Never edit a released entry, add a new one.
export const MIGRATIONS = [`
CREATE TABLE profile (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, timezone TEXT NOT NULL, currency TEXT NOT NULL, paydayDay INTEGER, theme TEXT NOT NULL DEFAULT 'system', hideAmounts INTEGER NOT NULL DEFAULT 0, onboardedAt TEXT);
CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('cash','savings','credit')), openingPaise INTEGER NOT NULL, creditLimitPaise INTEGER, archived INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL, idempotencyKey TEXT UNIQUE, requestHash TEXT);
CREATE TABLE statements (id TEXT PRIMARY KEY, accountId TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, statementDate TEXT NOT NULL, dueDate TEXT NOT NULL, balancePaise INTEGER NOT NULL CHECK (balancePaise >= 0), minimumDuePaise INTEGER NOT NULL CHECK (minimumDuePaise >= 0), UNIQUE (accountId, statementDate));
CREATE TABLE categories (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('expense','income')), name TEXT NOT NULL, nameKey TEXT NOT NULL, icon TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, UNIQUE (kind, nameKey));
CREATE TABLE commitments (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, amountPaise INTEGER NOT NULL CHECK (amountPaise > 0), categoryId TEXT NOT NULL REFERENCES categories(id), accountId TEXT NOT NULL REFERENCES accounts(id), dayOfMonth INTEGER NOT NULL, firstMonth TEXT NOT NULL, intervalMonths INTEGER NOT NULL, instalments INTEGER, note TEXT NOT NULL DEFAULT '', stoppedOn TEXT, idempotencyKey TEXT UNIQUE, requestHash TEXT);
CREATE TABLE occurrences (id TEXT PRIMARY KEY, commitmentId TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE, period TEXT NOT NULL, number INTEGER NOT NULL, dueDate TEXT NOT NULL, amountPaise INTEGER NOT NULL CHECK (amountPaise > 0), adjusted INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0, UNIQUE (commitmentId, period));
CREATE TABLE transactions (id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('expense','income','refund','transfer','repayment')), amountPaise INTEGER NOT NULL CHECK (amountPaise > 0), occurredAt TEXT NOT NULL, localDate TEXT NOT NULL, accountId TEXT NOT NULL REFERENCES accounts(id), toAccountId TEXT REFERENCES accounts(id), categoryId TEXT REFERENCES categories(id), merchant TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', method TEXT NOT NULL, refundOfId TEXT REFERENCES transactions(id), occurrenceId TEXT REFERENCES occurrences(id), version INTEGER NOT NULL DEFAULT 1, createdAt TEXT NOT NULL, idempotencyKey TEXT UNIQUE, requestHash TEXT, CHECK ((type IN ('transfer','repayment')) = (toAccountId IS NOT NULL)));
CREATE INDEX transactions_date ON transactions (localDate DESC, occurredAt DESC);
CREATE INDEX transactions_account ON transactions (accountId, localDate);
CREATE INDEX transactions_to_account ON transactions (toAccountId, localDate);
CREATE INDEX transactions_category ON transactions (categoryId, localDate);
CREATE INDEX transactions_occurrence ON transactions (occurrenceId);
CREATE INDEX transactions_refund ON transactions (refundOfId);
CREATE TABLE budgets (id TEXT PRIMARY KEY, month TEXT NOT NULL, categoryId TEXT NOT NULL REFERENCES categories(id), limitPaise INTEGER NOT NULL CHECK (limitPaise > 0), UNIQUE (month, categoryId));
CREATE TABLE goals (id TEXT PRIMARY KEY, name TEXT NOT NULL, targetPaise INTEGER NOT NULL CHECK (targetPaise > 0), targetDate TEXT, note TEXT NOT NULL DEFAULT '', createdAt TEXT NOT NULL, idempotencyKey TEXT UNIQUE, requestHash TEXT);
CREATE TABLE goal_entries (id TEXT PRIMARY KEY, goalId TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('contribution','withdrawal')), amountPaise INTEGER NOT NULL CHECK (amountPaise > 0), accountId TEXT NOT NULL REFERENCES accounts(id), date TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', idempotencyKey TEXT UNIQUE, requestHash TEXT);
CREATE VIEW effects AS SELECT accountId, CASE WHEN type IN ('income','refund') THEN amountPaise ELSE -amountPaise END AS deltaPaise, localDate FROM transactions UNION ALL SELECT toAccountId, amountPaise, localDate FROM transactions WHERE toAccountId IS NOT NULL;
`, `
DROP VIEW effects;
CREATE TABLE transactions_next (id TEXT PRIMARY KEY, type TEXT NOT NULL CHECK (type IN ('expense','income','refund','transfer','repayment','payback')), amountPaise INTEGER NOT NULL CHECK (amountPaise > 0), occurredAt TEXT NOT NULL, localDate TEXT NOT NULL, accountId TEXT NOT NULL REFERENCES accounts(id), toAccountId TEXT REFERENCES accounts(id), categoryId TEXT REFERENCES categories(id), merchant TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', method TEXT NOT NULL, refundOfId TEXT REFERENCES transactions(id), occurrenceId TEXT REFERENCES occurrences(id), version INTEGER NOT NULL DEFAULT 1, createdAt TEXT NOT NULL, idempotencyKey TEXT UNIQUE, requestHash TEXT, sharedPaise INTEGER NOT NULL DEFAULT 0 CHECK (sharedPaise >= 0 AND sharedPaise <= amountPaise), shares TEXT NOT NULL DEFAULT '[]', shareOfId TEXT REFERENCES transactions(id), shareId TEXT, CHECK ((type IN ('transfer','repayment')) = (toAccountId IS NOT NULL)), CHECK ((type = 'payback') = (shareOfId IS NOT NULL)));
INSERT INTO transactions_next (id, type, amountPaise, occurredAt, localDate, accountId, toAccountId, categoryId, merchant, note, method, refundOfId, occurrenceId, version, createdAt, idempotencyKey, requestHash) SELECT id, type, amountPaise, occurredAt, localDate, accountId, toAccountId, categoryId, merchant, note, method, refundOfId, occurrenceId, version, createdAt, idempotencyKey, requestHash FROM transactions;
DROP TABLE transactions;
ALTER TABLE transactions_next RENAME TO transactions;
CREATE INDEX transactions_date ON transactions (localDate DESC, occurredAt DESC);
CREATE INDEX transactions_account ON transactions (accountId, localDate);
CREATE INDEX transactions_to_account ON transactions (toAccountId, localDate);
CREATE INDEX transactions_category ON transactions (categoryId, localDate);
CREATE INDEX transactions_occurrence ON transactions (occurrenceId);
CREATE INDEX transactions_refund ON transactions (refundOfId);
CREATE INDEX transactions_share ON transactions (shareOfId);
CREATE VIEW effects AS SELECT accountId, CASE WHEN type IN ('income','refund','payback') THEN amountPaise ELSE -amountPaise END AS deltaPaise, localDate FROM transactions UNION ALL SELECT toAccountId, amountPaise, localDate FROM transactions WHERE toAccountId IS NOT NULL;
`, `
ALTER TABLE accounts ADD COLUMN upiId TEXT;
`, `
CREATE TABLE receipts (transactionId TEXT PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE, image TEXT NOT NULL);
`, `
ALTER TABLE goals ADD COLUMN picture TEXT NOT NULL DEFAULT 'target';
ALTER TABLE goals ADD COLUMN colour INTEGER;
ALTER TABLE profile ADD COLUMN largeAmounts INTEGER NOT NULL DEFAULT 0;
`, `
ALTER TABLE accounts ADD COLUMN otherUpiIds TEXT NOT NULL DEFAULT '[]';
ALTER TABLE transactions ADD COLUMN upiId TEXT;
`]
