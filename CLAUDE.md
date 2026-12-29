# Build Ledgerly — a personal expense management system

Act as the product designer, senior MERN developer and QA engineer. Work directly in this repository. Inspect the starter, write a short implementation plan, then execute it without waiting for approval on routine decisions. Deliver working software, migrations or indexes, tests and setup instructions. Keep the existing npm workspace structure. Use fictional data only. Do not deploy or connect to real banks.

## The experience

A salaried user in India opens the app on payday and wants to answer three questions in ten seconds. How much cash is free after upcoming commitments? Where has spending changed? What bill needs attention next? Make logging a ₹120 UPI lunch possible with one hand in under ten seconds using remembered defaults. Default to INR, en-IN grouping such as ₹1,25,000 and Asia/Kolkata. Make the product name easy to change.

## Visual direction

Design a quiet, refined finance workspace. Open directly to Overview after sign-in. Use warm off-white #F6F7F3, ink #152C29, evergreen #10483D, mint #C5F4D8 and burnt red #AD382B for problems. Use a locally bundled sans such as Manrope, tabular numbers, 14–16px body copy, 32–40px primary figures, 8px spacing increments, thin dividers and 14px radii. Reserve shadows for floating surfaces. Use Lucide icons with consistent stroke. Avoid rainbow gradients, oversized greetings, decorative charts and grids of identical cards.

At 1440px use a 224px collapsible navigation rail, a flexible main area with 32px gutters, a month switcher, amount privacy toggle and a prominent Add transaction button. Use a simple custom ledger glyph as the brand mark. Group navigation into Overview, Transactions, Accounts, Budgets, Bills & debt, Goals, Reports and Settings.

Give the dashboard a single focal point. A deep evergreen summary panel shows “Available until payday” in large mint numerals, the next payday and a disclosure revealing the exact calculation. Beside it list upcoming obligations by due date with a clear overdue state. Below, pair a wide cumulative spending line chart against the equivalent days last month with a compact ranked category breakdown. Finish with recent activity showing merchant, category, account, date and signed amount. Clicking a category or chart point opens matching transactions with visible, removable filters. Keep the payday summary clearly labelled as live when browsing past months.

At 390px use a single column, compact bottom navigation, central quick-add button and a More menu. Convert table rows to readable grouped lists. Use a right drawer on desktop and a bottom sheet on mobile for entry. Focus the amount first, show a numeric keypad, remember the previous account, offer recent categories and support saving with Ctrl/Cmd+Enter. Handle focus return, Escape, keyboard navigation, visible labels, reduced motion, chart text alternatives, dark mode and accessible contrast. Provide meaningful empty, loading, retry, offline and validation states. Use short transitions. Never depend on colour alone.

## Build the following workflows

1. Registration, login, logout and protected routes. Onboard with payday, opening balances and optional monthly commitments. New users start empty. Provide a separate opt-in local demo seed with 90 days of coherent fictional transactions.
2. Accounts for cash, savings and credit cards. Show statement balance, current outstanding, credit limit, minimum due, due date and payment history separately. UPI is a payment method linked to a funding account. Support income, expenses, refunds, transfers and card repayments. Allow editing, deletion with confirmation, search, pagination, date ranges and combined filters. Include category management and notes.
3. Monthly category budgets with spent, remaining and overage. Show alerts at 80% and 100%. Support recurring salary, rent, family commitments, subscriptions and EMI schedules. Let users mark an occurrence paid against an existing or new transaction. Show partial payments, remaining instalments and overdue amounts. Never infer interest or payment terms the user has not supplied.
4. Goals such as an emergency fund or gold purchase. Track target amount, date, contributions and withdrawals. Explain remaining monthly savings needed. Let users reserve money already held in an account without creating a second asset.
5. Reports with monthly income, net spending, cash flow, category comparison and filter-aware CSV export with spreadsheet formula protection. Show exact amounts on hover and tap. Derive insights from actual records, for example “Dining is up ₹850 compared with the first 12 days of last month.” Handle zero baselines honestly. Include settings for payday, categories, theme and privacy.

## Financial rules and acceptance examples

Store money as integer paise, validate safe integer ranges and format at the UI boundary. Store event instants in UTC and evaluate calendar dates in the user's timezone. Clamp recurring days to month end without shifting the next month's original day. Keep scheduled occurrences separate from posted transactions. Use one canonical transaction with balanced account effects for transfers. Derive balances from opening amounts and posted effects. Make edits, reversals, retries and concurrent submissions safe.

Available until payday equals liquid balances minus reserved goal funds held in those balances minus unpaid commitments due before next payday, including arrears. A bill linked to a card statement must be counted only once. Use remaining statement due by default and disclose the policy. Exclude unused credit and future salary. Show negative values as shortfalls. If payday is missing, ask for it and show cash balance only.

Test with ₹50,000 liquid funds, ₹5,000 reserved, ₹12,000 unpaid rent and ₹3,000 card statement due before payday. Available is ₹30,000. Paying rent reduces cash and unpaid rent equally, so available remains ₹30,000. Moving ₹2,000 between owned savings accounts changes neither spending nor total cash. A ₹600 credit purchase increases spending and outstanding once. Repayment reduces cash and outstanding without creating another expense. A ₹100 linked refund reduces net spending to ₹500. Test each case independently where appropriate.

## Engineering and delivery

Use React with Vite, JavaScript ES modules, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod and Recharts. Keep Express, Node.js, MongoDB and Mongoose. Organize client code by feature and separate API routes, validation, services and models. Centralize ledger calculations server-side. Use versioned REST endpoints, consistent error responses and indexed user/date queries. Retain the health check and local proxy.

Use Argon2id password hashing, server-side sessions in MongoDB, HttpOnly SameSite cookies with Secure in production, CSRF protection, login throttling and strict request allowlists. Scope every query, aggregation, export and referenced record to the authenticated owner. Never log secrets or personal financial records. Avoid storing credentials or session tokens in localStorage. Use unique occurrence keys and idempotency keys. Document any database topology requirements.

Implement in working stages. First complete authentication, accounts and posting an expense through to a refreshed overview. Then implement the remaining workflows and visual polish. Run checks after each stage. Remove all dead controls, static totals and placeholder routes before finishing.

Add unit tests for the examples above, month boundaries and recurring duplicates. Add API integration tests for owner isolation, invalid amounts, duplicate payments and edit/delete consistency. Use Playwright for signup, adding an expense, refreshing, filtering and exporting. Inspect layouts at 390, 768 and 1440px and fix clipping or overflow. Verify the production build. Update README with exact commands, environment variables, seed and test instructions. Finish with a concise summary of changes, commands run, results and anything unverified. Never claim a check passed without running it.
