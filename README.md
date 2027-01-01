# MG Wallet

A personal money tracker that answers one question first: what is free to spend until payday. It comes in two forms that share the same screens and the same money rules.

"Safe to spend today" shares what was free this morning over the days until payday, today included, rounded down to whole rupees. Paying a planned bill does not use it up. A card purchase does, on the day it is made. The rule is `dailyAllowance` in `server/src/domain/ledger.js`, used by both forms.

| | Web app | Phone app (iPhone and Android) |
| --- | --- | --- |
| Folders | `client`, `server` | `mobile` |
| Built with | React, Express, Mongoose | Ionic React, Capacitor |
| Data | MongoDB, one account per person | SQLite file on the phone, no sign-in or server |

They do not sync, and two phones do not either. Move records between phones with a backup file. Use fictional data while developing.

Both apps have:

- **Monthly summary:** a finished month on one page, compared with the month before. Open it from Reports, or from Overview in the first week of a month.
- **Export:** the filtered transactions as an Excel file with totals and a page by category, or as CSV. Text is never stored as a formula. `server/src/domain/xlsx.js` writes the file without a library.
- **Overdue bills:** several late dates of one bill are shown together, and Overview gathers all late payments in one line.

## Web app

Needs Node 22.12 or newer and MongoDB on `127.0.0.1:27017`. A standalone server is enough.

```
npm install
npm run dev
```

Open the address Vite prints. The API health check is at `http://127.0.0.1:5000/api/health`.

**Demo data (optional):** `npm run seed:demo` adds a fictional person, and `npm run seed:demo -- --reset` rebuilds them. The sign-in is at the top of `server/scripts/seed-demo.js`. The seed refuses to run in production.

**Production:** run `npm run build`, then `npm start` with `NODE_ENV=production`. The API serves the built client. Put HTTPS in front of it, because production cookies are `Secure`.

**Settings:** copy `server/.env.example` to `server/.env`. Nothing is required for local development.

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/ledgerly` | Database |
| `PORT`, `HOST` | `5000`, `127.0.0.1` | API address |
| `CLIENT_ORIGIN` | none | Set when the browser uses a different origin from the API |
| `TRUST_PROXY` | none | Number of reverse proxies in front of the API |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | see seed script | Demo sign-in |

## iOS app

**Preview on any computer:** `npm run dev:ios`, then open the address and use the browser's phone view. The preview keeps its data in that browser.

**Install on your iPhone for free, without a Mac**

1. Put this project in a GitHub repository. On the Actions tab, choose "Build iPhone app", then "Run workflow".
2. When it finishes, open the run, download `Ledgerly-iPhone` and unzip it. `Ledgerly.ipa` is the full app. `Ledgerly-no-widget.ipa` is the same app without the Home Screen widget, in case the first one does not install.
3. On Windows, install [Sideloadly](https://sideloadly.io/). It also needs iTunes and iCloud from Apple's website, not from the Microsoft Store.
4. Connect the iPhone by cable and tap Trust. In Sideloadly, choose the `.ipa` file, enter your Apple ID and press Start.
5. On the iPhone, turn on Settings > Privacy & Security > Developer Mode, and trust your Apple ID under Settings > General > VPN & Device Management.

With a free Apple ID, the app stops opening after 7 days. Install it again over the old copy with the same Apple ID to continue. Do not delete the app first, because that deletes its data.

Public repositories build for free. Private ones on GitHub Free have a monthly allowance, and Mac time uses it about ten times faster than Linux.

**Or use a Mac with Xcode 27 and Node 24.** Copy the project without `node_modules`, then:

```
npm install
npm run ios:sync
npm run ios:open
```

In Xcode, choose the App target, set your team under Signing & Capabilities, choose a device and press Run. After changing any code, run `npm run ios:sync` again.

`ios:sync` stops with a symlink error on Windows unless Developer Mode is on. Running it on the Mac is what matters, because it writes the paths Xcode uses.

**Before publishing:** change `com.example.ledgerly` to your own identifier in `mobile/capacitor.config.json`, in Xcode, and in `mobile/ios/App/Shared` (the shared folder name used by the widget). App Store privacy details and listing are not prepared.

## Android app

The Android app has the same screens, data and version number as the iPhone app. Both come from `mobile`. Preview it with `npm run dev:ios` and open `/?phone=android`.

**Install it on an Android phone** (Android 8 or later)

1. On the Actions tab, run "Build Android app". It also runs the app on a simulated phone.
2. Download `Ledgerly-Android` from the run and unzip it. The file inside is unsigned, and Android refuses unsigned apps.
3. Sign it on your computer: `node mobile/scripts/sign-apk.mjs app-release-unsigned.apk MG-Wallet.apk key.pem cert.pem`
4. Copy the signed `.apk` to the phone, open it and allow installing from that app when Android asks.

Make the key once, with OpenSSL: `openssl req -x509 -newkey rsa:3072 -nodes -days 10000 -subj "/CN=MG Wallet" -keyout key.pem -out cert.pem`. **Keep both files safe and never put them in the repository.** Android only updates an app signed with the same key. Without it, the app has to be deleted first, along with its data. An installed Android app does not expire.

**What differs from the iPhone**

- App lock uses the fingerprint, face or screen lock. While it is on, the app's picture in the recent apps list is hidden.
- Files are saved to a place you choose, such as Downloads or Google Drive, instead of through the share sheet.
- A receipt photo has two buttons, one for the camera and one for the gallery.
- Reminders can arrive some minutes after 9 am, because Android groups them to save battery.
- Google's automatic backup is off, so save a backup in Settings.
- Android System WebView 111 or later is needed. The Play Store keeps it up to date.

To build on a computer with Android Studio: `npm run android:sync`, then `npm run android:open`. The native code is in `mobile/android/app/src/main/java`.

**For each new version,** raise the number in both `mobile/ios/App/App.xcodeproj/project.pbxproj` and `mobile/android/app/build.gradle`. A test fails if they differ. Then run both builds.

## Phone app features

**The top bar**

Each page has its own top bar with its icon, name, one line from your records (such as "3 overdue") and its main button. It stays in place while the page scrolls. The bar is in `mobile/src/overrides/components/Page.jsx`, the icons are in `mobile/src/icons.js`, and each page passes its own `line`.

**Calendar**

- Transactions can be shown as a list or as a month. Each day carries what you spent, net of refunds and of other people's shares, so the month adds up to the same figure as Overview. A stronger shade means more spent, and an arrow marks money in.
- Choosing a day lists its transactions, or offers to add one for that date. Export then saves the month on screen.

**In accounts:** the payday panel on Overview lists what each bank and cash holds, beside the figure or under it when there is no room. These are whole balances, so together they can be more than "Available until payday", which has bills and goals taken off.

**Bills until payday**

- Bills & debt starts with a line from today to payday. It begins with the cash you hold after goals, takes off each unpaid bill in order, late ones first, and ends with the figure on Overview. A bill charged to a card is shown but counted through that card's statement.

**Pictures behind the pages (phone app)**

- Overview shows one place at four times of day: morning from 5 am, afternoon from 12, evening from 5 pm and night from 9 pm. The greeting follows the same hours, also in the web app. The sheet with your figures slides over the picture while you scroll.
- Every other page has its own colour and drawing. They are drawn in code (`mobile/src/scenery`), need no internet, and have light and dark versions. Screen readers skip them.
- Text colours in light mode are slightly darker in the phone app (`scenery.css`), so that text stays readable on a tinted page.

**Goal pictures and larger amounts**

- A goal has one of 15 pictures and 5 colours, chosen when it is added or edited. Goals from before version 1.18 show the target and keep their colour.
- Settings, Display, Larger amounts makes rupee figures 20% bigger. It is off until you turn it on.

**Can I afford this?**

The row under "Safe to spend today" on Overview takes a price and says whether it fits before payday without touching bills or goals, and what the daily amount becomes. It saves nothing by itself: a price that fits can be added as an expense, one that does not can become a goal. It counts on paying now from cash or savings. The rule is in `client/src/lib/afford.js`.

**The first start**

Three welcome screens come before setup, and are shown until a name is saved. They return only after "Erase all data". The drawings are in `mobile/src/welcome/scenes.jsx` and their movements in `welcome.css`; their amounts are made up. With reduced motion they are still.

**Add an expense after paying with Google Pay**

The link `ledgerly://add` opens the Add screen with UPI selected. `amount`, `note` and `merchant` are optional, as in `ledgerly://add?amount=120&note=Lunch`. Nothing is saved until you tap Save. Neither phone lets apps see Google Pay payments. On an iPhone, the link can be opened by an automation in the Shortcuts app:

1. Automation > New Automation > App. Choose Google Pay, select only "Is Closed", and choose Run Immediately.
2. Add the action "Open URLs" with `ledgerly://add`.

In a browser preview, open `/?link=ledgerly://add`.

**Scan & Pay (trial)**

Scan & Pay on Overview reads a UPI QR code with the camera, takes the amount and category, and opens Google Pay with the details filled in. You approve the payment in Google Pay. The app cannot rely on an answer from it, so it then asks whether the payment went through and saves an expense only if you say yes. The question waits on the phone until it is answered, and the shortcut above is ignored while it waits.

**UPI IDs for each bank:** a bank account can hold up to 10 UPI IDs (Accounts > the bank > Edit). Scan & Pay lists each one under "Paid from" and starts with the one last used at that shop. With more than one choice, a reminder of the bank and UPI ID to pick appears just before Google Pay opens. The UPI link has no field for the payer's bank, so MG Wallet cannot select it for you, and your own UPI IDs are never put in the link. If you picked another bank there, "Did it go through?" lets you correct it before saving. The first UPI ID is the main one and receives your own transfers.

**Pay inside Google Pay:** Google Pay may refuse a payment that another app fills in, sometimes with a message about the bank limit. This second button, also offered after a refused payment, copies only the UPI ID and opens Google Pay at its own start. You scan or paste there, enter the amount and pay, then come back and say how it went. On an iPhone the copied UPI ID is removed after ten minutes.

**Add money**, under each bank on Accounts, opens the same form with that bank already chosen as the receiver. Google Pay can only send, so the money comes from another bank of yours.

**Transfer with Google Pay** on Accounts moves money between your own banks the same way, and appears once you have two bank accounts. It uses the receiving bank's main UPI ID, or asks for one and remembers it. A yes saves a transfer, which is not spending. Google Pay has no public link to its own self transfer screen, so this is a payment to your own UPI ID, and you choose the paying bank in Google Pay.

The app cannot confirm a payment, and Google Pay may refuse some codes opened this way. Only `upi://pay` codes are read. Automatic payment (mandate) codes and older card network codes are refused with a message. In a browser preview, open `/?code=` followed by the encoded text of a code.

**Your name:** setup asks what to call you, and Overview greets you by it. It is stored in the `profile` table on the phone and can be changed in Settings. The web app uses the name from sign-up.

**Colours:** money in is green, spending is coral and moves between your own accounts are blue. A sign, arrow or word always says the same. Buttons and chosen options are dark green, so red is left for spending and problems. Each spending category keeps one of five colours for its icon. The colours are set at the top of `client/src/styles/index.css` and chosen in `client/src/lib/tones.js`.

**Lock, reminders and widget**

- Settings > App lock asks for Face ID, a fingerprint or the phone's own passcode each time you open or return to the app. It covers the screen. It does not encrypt the data.
- Settings > Reminders sends notifications at 9 am before a bill or card payment is due and again on the day, a weekly one on Mondays and, if you turn it on, a monthly one on the 1st. They are planned on the phone each time the app is open, up to about two months ahead.
- Meal payments, off until you turn it on, asks at breakfast, lunch and dinner time if no dining expense was added for that meal, with Add and Skip buttons. Each meal has its own time and switch. An expense counts for the meal named in its note or merchant, or else for the nearest meal time. A week is planned ahead, so the reminders stop if the app is not opened for a week.
- The widget shows what is available until payday. On iPhone it gets the figure through an App Group, or a shared keychain entry if the group is missing. Tools that install with a free Apple ID may allow neither. The widget then says that it cannot share data, and the rest of the app is unaffected.

**Receipts:** an expense can hold one photo, phone apps only. It is made smaller (1200 pixels, usually under 200 KB) and stored in the database, without the place and time a camera adds. Deleting the transaction deletes its photo.

**About the data**

- The file is not encrypted by the app. It relies on the phone's own lock and storage protection.
- iPhone backups include it. Set `iosExcludeFromBackup` under `CapacitorSQLite` in `mobile/capacitor.config.json` to leave it out.
- Deleting the app deletes the data. Settings, Backup saves every record and receipt photo as one readable JSON file, and restores it there or on the first setup screen. A restore checks the file, then replaces everything or changes nothing. App lock and reminder settings are not in the file. After 30 days without a backup, Overview asks for one, and so does a notification if notifications are allowed. The reminder can be turned off in Settings.
- Settings has "Erase all data".

**How it fits together:** `mobile/src/local` answers the same requests as the web API, using SQLite. A file in `mobile/src/overrides` replaces the web file at the same path, such as the page frame and sheets. Everything else comes from `client/src` and `server/src/domain`. To change the database, add an entry to `mobile/src/local/schema.js` and never edit a released one.

## Semippom, the online edition

A separate app with sign-in, in `online/`. The plan is in [docs/MANY-USERS-PLAN.md](docs/MANY-USERS-PLAN.md). It has the sign-in pages and all the money pages, in a browser and as an iPhone and Android app that install beside MG Wallet. An expense can hold a receipt photo. The phone apps also have Scan & Pay, the app lock, reminders and the widget. Moving records from MG Wallet is not there yet. Use made-up data only.

The pages are the ones MG Wallet uses (`mobile/src/Tabs.jsx`). They ask one Supabase Edge Function, `online/server`, which checks the sign-in and then runs MG Wallet's own money rules (`mobile/src/local`) on Postgres, as that person. In a browser the sign-in is kept in memory only, so reloading the page signs you out. The phone apps keep it in the iPhone Keychain or, encrypted with an Android Keystore key, in the app's own storage. The apps need internet for everything.

1. Create a Supabase project in the South Asia (Mumbai) region.
2. Run the files in `online/supabase/migrations`, in the order of their names, in the project's SQL Editor. Keep `ledger` out of the exposed schemas.
3. Make the project's sign-in settings the same as in `online/supabase/config.toml`, and use the two emails in `online/supabase/templates`. They send a code instead of a link. The Free plan only allows this once an email sender of your own is connected (Authentication, Emails, SMTP Settings). Until then the email holds a link. "Confirm email" is off while testing, so people go straight in after registering. Turn it on before anyone else uses the app.
4. Copy `online/.env.example` to `online/.env.local` and fill in the project's address and publishable key. Never put the secret key or database password there.
5. Run `npm run build:function -w online`. In the dashboard, under Edge Functions, make a function named `ledger` from `online/supabase/functions/ledger/index.ts`, with "Verify JWT" on. Do this again after a change to `online/server`, `mobile/src/local` or `server/src/domain`.
6. Run `npm run dev -w online` and open http://localhost:5195.

**Phone apps:** the native projects are `online/ios` and `online/android`, with the ID `com.example.semippom`. They use the opening, the status bar and the file saving of MG Wallet (`mobile/src/device`). The GitHub Actions workflow **Build Semippom** makes both. Save the two values of `online/.env.local` as repository secrets with the same names first. It gives an unsigned `.ipa` for Sideloadly and an unsigned `.apk` for `node mobile/scripts/sign-apk.mjs unsigned.apk signed.apk key.pem cert.pem`. The build also registers a made-up person on the real server from a simulated phone, restarts the app, and deletes that person again. The logo is `online/brand/logo.webp`, and `node online/scripts/pictures.js` draws the icons and the opening screen from it.

**Receipt photos** are files in a private Supabase Storage bucket, one folder for each person. The function passes them on with the person's own sign-in, and the owner rules of the bucket check every file again. One account can keep 300. Deleting a transaction or the account deletes its photos.

**Lock, reminders and widget** work as in MG Wallet and use the same code (`mobile/src/device`). They belong to one phone and one person: signing out turns off the lock, cancels the reminders and empties the widget. There is no backup reminder, because the records are online.

`npm test -w online` checks the tables, the owner rules and the function in a small Postgres. It runs the finance suite through the function, and sends hundreds of random changes to the phone's database and to Postgres to see that every answer is the same. `npm run test:e2e -w online` checks the pages with the real function and a stand-in for Supabase's sign-in service, also as they run inside the phone apps, with a stand-in for the phone.

## Tests

```
npm test
npm run test:e2e
npm run test:e2e:ios
```

- `npm test` runs the server tests, which need MongoDB and use throwaway databases, and the phone ledger tests. One finance suite runs against MongoDB, SQLite and, with `npm test -w online`, Postgres.
- `npm run test:e2e` drives the web app in the installed Chrome using the `ledgerly_e2e` database. Set `E2E_PROD=1` after `npm run build` to test the production build.
- `npm run test:e2e:ios` drives the built phone app at phone and tablet sizes in Chrome. One test uses the Android wording and Back button. None of them test the native SQLite plugin, Face ID, notifications, the widget or Safari's engine. The GitHub builds check some of these on a simulated iPhone and, with `mobile/scripts/android-check.mjs`, on a simulated Android phone. The iPhone build also measures the date boxes in Safari with `mobile/scripts/datecheck.mjs`.
- Set `PW_CHANNEL=msedge` to use Edge.

## Renaming

The app was first called Ledgerly. That word is still used where nobody sees it: the app identifier, the `ledgerly://` link, file names and the database name. Changing the identifier would make the phone treat it as a different app with no data.

To change the visible name again, edit `client/src/config/brand.js`, the titles in `client/index.html` and `mobile/index.html`, and `appName` in `mobile/capacitor.config.json`. Change the display name in both `Info.plist` files, `strings.xml` in `mobile/android`, `mobile/public/update.html`, and the few sentences in the Swift and Java files and `mobile/src/device`. Then run `node mobile/scripts/splash.js` to redraw the icon and splash screen. The ring in `mobile/index.html` and `AppLock.swift` is drawn in code so that it can move. If you change `mark`, change it there too.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the money rules and security design.
