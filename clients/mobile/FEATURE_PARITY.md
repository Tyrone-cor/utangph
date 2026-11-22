# Web and mobile feature audit

Reviewed against `clients/web/src/App.tsx`, `Pages.tsx`, `Workflows.tsx`,
`AccountLinking.tsx`, the authentication screens, and the shared finance model.
The mobile app uses the same API, account identity, workspace revision, and financial calculations.

| Web capability | Native location / behavior |
| --- | --- |
| Register, sign in, recover/reset password, sign out | Authentication screens; password recovery also in Account |
| Session restoration and expired-session handling | SecureStore-backed session; API deadlines return control to the form |
| Dashboard balances, quick actions, recent records, groups, due prompts | Home; balance cards open the corresponding tracker direction; group cards open that group |
| Consistent iconography and wallet logo | Web SVG paths shared through `clients/shared/icons.ts`; native SVG renderer |
| Search people, expenses, notes, payment methods/references, groups | Search button in the persistent header; bill titles/notes are also searchable |
| Personal debt creation/editing, groups, dates, notes, receipts | Add utang / Edit record; native document picker for JPG, PNG, WebP, PDF |
| Direction/status tabs, partial/settled/overdue, sorting and advanced filters | Utang; date/due/amount bounds, include archives, clear filters, four sort orders |
| Payments, pending evidence, confirmation/dispute, references, receipt downloads | Record payment and debt details; pending evidence does not reduce balances |
| Cancellation and archiving with history preservation | Debt details; shared records retain server authorization and source reservations |
| Verified account search, explicit consent, debt proposals and responses | Add shared debt / Link record; accept, decline, cancel in details |
| Email-bound invitations, expiry/revocation and acceptance | Invite form, native share sheet, invitation screen and retained sign-in links |
| Original private history after an account link | Shared debt details show the preserved original record, payments and attachments |
| Equal/custom/percentage/itemized splits, fees, discounts, multiple payers | Split a bill, live share preview; notes and receipt attachment |
| Bill shares, initial payers, original transfers and repayment tracking | Bill details with linked debt records and receipt export |
| Group creation, categories, photo and description | Create group; native image selection or camera |
| Group member addition/removal and outstanding-balance guard | Group details; first organizer retained, names remain private bookkeeping |
| Expense history, settlements, goals, pledges and confirmations | Group details; contribution dates and references supported |
| Reminder recipient, tone, message preview/copy, linked record, date | Reminder form; native clipboard and share sheet |
| Private and account reminder scheduling | Private follow-ups remain manual; account reminders support Send Now or automatic delivery at a future date/time in an IANA time zone |
| Scheduled/sent/cancelled history, editing, cancellation, immediate delivery | Reminders; shared backend records, optimistic revisions and stable creation IDs keep web and mobile synchronized |
| Delivery receipt recovery after a failed workspace save | Retains the receipt for retry; the server also deduplicates the stable request ID |
| Notification feed, read state, mark all read, record/group navigation | Header bell / More → Notifications; push opt-in and device status in Account |
| Native remote push | Automatic registration on sign-in/resume/token rotation; explicit opt-out, signed-in notification taps, separate delivery queue; Firebase/APNs credentials required |
| Reports: month/last month/three months/year/custom/all, group selection | More → Reports; current balances and period-specific records/repayments |
| Lending/borrowing chart, confirmed received/paid totals, record drill-down | Reports; accessible chart labels and tappable record rows |
| CSV with payment history and spreadsheet formula protection | Reports and tracker; actual UTF-8 CSV file through the native share/save sheet |
| Complete workspace JSON export | Account → Download complete workspace |
| Profile name/display name/mobile and photo replacement/removal | Edit profile; selected photo previews before saving; avatars update immediately |
| Public identity/username/photo, email verification/resend | Account identity; public photo edits refresh the private workspace revision |
| Private payment instructions | Edit profile & payment details; existing QR data is preserved |
| Reminder prompts, weekly check-in preference, currency/time zone/privacy | Account; weekly digest delivery remains inactive as on the web |
| Plus information | More → UtangPH Plus; announced features remain coming soon |

The browser landing page and its local sample demo are marketing/demo entry points, not live account
features. Browser push and browser downloads use native device notifications and the OS share/save
sheet on mobile. The web's announced receipt scanning, subscriptions, automatic email digests,
SMS, shared group access and automated account deletion remain unavailable on both platforms.

## Verification and device handoff

Automated checks cover navigation, search, group membership guards, photo drafts/removal, immediate
avatar updates, attachments, file contents and cleanup, report/filter boundaries, pending payments,
scheduled reminders and delivery receipt retries. Android and iOS exports check native bundling.
These checks do not emulate a physical device's picker, permissions, camera, or share sheet.

The subsequent push implementation was validated with 350 Laravel tests, 249 client tests,
TypeScript, PHPStan, Rector, Pint, OpenAPI legible, the web build and Android/iOS exports.
Herd PHP 8.5 was explicitly authorized for the push task because locked dependencies require it.
Actual provider delivery still needs Firebase/APNs credentials and a rebuilt native app;
see [mobile push setup](PUSH_SETUP.md).

The added native modules require rebuilding the development client once. From `clients/mobile`:

```powershell
npx eas-cli build --profile development --platform android
# On an iPhone, use --platform ios and install the matching development build.
npm start
```

Install the new development build on the phone, then open the same Expo development server.
Before release, verify photo/camera permission prompts, photo save/removal on web and phone,
PDF receipt opening, CSV/JSON saving, and push delivery with configured provider credentials.
HTTPS App/Universal Links require deployment-domain association; the existing web links retain
their browser fallback and the `untangph://` scheme is handled by native builds.
