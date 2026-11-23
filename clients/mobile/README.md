# UntangPH mobile

React Native + Expo SDK 58 + TypeScript, using the same Laravel API and saved workspace as the
web app. The interface uses native controls, a five-tab navigation bar, keyboard-aware sheets,
pull-to-refresh, and Android back navigation.

The shared [native design system](DESIGN.md) defines the palette, typography, controls,
responsive layouts, and navigation conventions used throughout the app.

Run commands from the repository root (use `npm.cmd` if PowerShell blocks `npm.ps1`):

```powershell
npm install
npm run dev:mobile
```

Copy `.env.example` to `.env` here and set `EXPO_PUBLIC_API_URL` for the actual device.
During local development, Metro forwards `/v1` on its own port to the Laravel API at
`127.0.0.1:8000`. Use `http://10.0.2.2:8081/v1` for an Android emulator,
`http://127.0.0.1:8081/v1` for an iOS simulator on the API host, and
`http://YOUR_PC_WIFI_IP:8081/v1` for a physical phone. Use the host and port shown by Expo;
`10.0.2.2` only works in the Android emulator. Keep Laravel running alongside Expo.

This development proxy allows the API to stay bound to loopback and preserves its existing host
checks. It does not require the React web server. It forwards only `/v1` requests; Expo's bundle,
inspector, and reload routes keep working. Restart Expo after changing `metro.config.js`.

Metro also watches `clients/shared` explicitly so newly added shared modules are available to the
installed development app. After changing the watched folders, restart with
`npx expo start --dev-client --clear --port 8082` (or the port you normally use).

After editing `.env`, fully reload the app from its developer menu so Expo inlines the updated
URL. A development build can use the new JavaScript without rebuilding its native binary.
Requests now time out after 15 seconds and return the sign-in button to an available state.

You can also point the app directly to an API bound to a LAN-accessible address on port 8000.
See [full stack setup](../../docs/full-stack-setup.md) for backend host and firewall configuration.
The API and Expo must both be reachable from the device. Keep `/v1` on the URL and use HTTPS
for deployed builds. Do not overwrite an existing `.env` while copying the example.

## Features

- Dashboard with net balance, receivables, payables, recent records, and reminder prompts.
- Searchable utang tracker, personal records, editing, payments, cancellation, and archiving.
- Verified account search, debt proposals, acceptance/decline, private-record linking,
  creditor payment review, email-bound invitation creation/revocation, and invitation acceptance.
  Proposals require explicit agreement; invitation links use the native share sheet.
- Equal, custom, percentage, and itemized bill splits, fees/discounts, multiple payers, and
  settlement plans. All arithmetic uses the shared integer-centavo finance module.
- Groups, contribution goals, received contributions, pledges, and pledge confirmation.
- Personal reminder schedules, account reminder delivery, notification feed, and read status.
- Global header search across people, expenses, notes, payment references, groups, and bills.
- Reports with all web period/group filters, lending/borrowing charts, and CSV file exports.
- Matching web SVG icons, native profile/group photos, camera access, receipt/PDF uploads,
  and attachment opening/saving through the OS share sheet.
- Profile and payment details, public account identity, email verification, notification
  preferences, device push setup, and sign-out.

The workspace refreshes on return to the foreground and every 30 seconds while active. Saves
use the API revision and preserve shared-source history. A conflicting web edit requires an
explicit refresh before another save. Failed forms stay open. Shared creates/payments reuse
idempotency keys after connection failures; delivered reminder receipts survive a failed history
save without sending the reminder twice. No financial records are stored in device preferences.

Auth uses the shared API/session packages and stores the token and expiry with Expo SecureStore.
The app validates a saved session with `/auth/me` before displaying the account. Registration,
password recovery, verification actions, and sign-out use the existing API. The existing web
password reset form remains available; return to the app after changing your password.

## Links and notifications

Installed native builds recognize these `untangph` scheme links:

```text
untangph://utang/linked-<debt-ulid>
untangph://invitations/<64-character-invitation-token>
untangph://reset-password?token=<reset-token>&email=<encoded-email>
```

Debt/invitation links are retained through sign-in. Push taps open the matching shared debt.
The parser also recognizes the existing HTTPS web paths when the OS delivers them to the app.
Universal Links / Android App Links still require your own domain association and native app
configuration; HTTPS links currently open the web fallback. Rebuild the native app after changing
its scheme. Expo Go has its own development URL scheme.

Device push requires the API's Expo push provider, native credentials, and the EAS project ID
in `app.json` (or the `EXPO_PUBLIC_EAS_PROJECT_ID` override). Permission is requested only when the user enables notifications.
Use a physical development or release build to verify push delivery; the in-app feed works
without push credentials. Personal reminders stay in your workspace; they are not background
alarms, SMS messages, or emails.

Registered-account reminders offer **Send Now** and **Schedule for Later**, with a date, 24-hour time
and IANA time zone. Both apps use the same persistent API reminders. The backend scheduler queues
due deliveries every minute and recovers overdue work after downtime; it needs a worker consuming
`default`, and `push` for device alerts. Sending does not depend on either app remaining open. Schedule
edits, cancellation and sent status sync on refresh. Existing private/manual drafts keep their manual
behavior. See [deployment](../../docs/deployment.md) for the required processes and delivery limits.

Follow [mobile push setup](PUSH_SETUP.md) to add Firebase/FCM or APNs credentials and rebuild.
The app re-registers permitted devices on sign-in/resume and token rotation. Home offers an
opt-in card when permission is needed; Account shows device registration status and opt-out.
Backend push deliveries use the separate `push` queue, which needs its own worker or a worker
configured with `--queue=push,default`.

Profile photos can be selected, replaced, or removed on the phone. Profile changes update avatars
immediately and sync to the web account. Group creation supports photos. Debt, payment and bill
forms accept JPG, PNG, WebP and PDF attachments up to 600 KB. Existing payment QR data is preserved.
CSV exports include full payment history; Account also exports the complete workspace as JSON.
Exports and attachments create temporary files, open the native share/save sheet, then clean up.

The SVG, image picker/manipulator, document picker, clipboard, filesystem and sharing modules need
one new development build before an existing development client can run this update. Use
`npx eas-cli build --profile development --platform android` (or `ios`) from this directory,
install the resulting build, and reconnect to Expo. Ordinary later JavaScript changes need only
a reload. See the [feature parity audit](FEATURE_PARITY.md) for the complete screen mapping and
device verification checklist.

## Checks and builds

```powershell
npm run check
npm test
npm run build:web
npm run build:mobile
```

Native hook, form, and link tests run in the existing web Vitest suite with native platform
adapters. They cover save concurrency, stale refreshes, conflicts, shared-source protection,
retry keys, exact splits, payment limits, and reminder delivery recovery. They complement device
testing; they do not emulate iOS/Android layout or permissions.

Authentication, workspace pages, and modal forms share `KeyboardScrollView`. It uses Android
keyboard avoidance with a measured screen offset and native keyboard insets on iOS. Shared
`Field` inputs scroll into view when focused, when the keyboard opens or changes size, and when
the form layout changes. Keep new inputs inside these shared containers to retain that behavior.

On a small Android phone and an iPhone, verify the registration confirmation, Account username,
and the last notes/reference fields in debt, split, payment, and profile forms. Switch between
fields while the keyboard stays open, change keyboard types, dismiss it by dragging or using
Back/Done, and reopen it. Check multiline inputs and larger text sizes, and confirm that buttons
respond to the first tap and closing a sheet restores the normal layout.

`npm run build:mobile` exports Android and iOS JavaScript bundles. It does not create signed
installable binaries. Android emulation needs Android Studio; iOS simulation and local iOS
builds need macOS/Xcode. Production app links and signing identities require your own domains
and developer accounts.

Before distributing, test on devices: sign in/register; open a debt link before sign-in; create
and repay a personal debt; accept and review a shared debt between two accounts; split a bill;
record a group contribution; send an account reminder; edit the same workspace on web to trigger
a conflict; background/foreground the app; and check keyboard, safe areas, accessibility, and push.

See the [Expo monorepo guide](https://docs.expo.dev/guides/monorepos/) and
[Expo CLI export reference](https://docs.expo.dev/more/expo-cli/) for the workspace bundler setup.
