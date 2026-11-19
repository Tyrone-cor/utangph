# Application verification — 15 November 2026

The current application passed **474 distinct automated tests and 84 browser checks**. The complete 325-test backend suite passed separately on SQLite and PostgreSQL. No application defect was reproduced in the completed checks, so no application code changes were needed.

These results were produced by this audit. Earlier QA reports were used to identify features, then their checks were run again against the current working tree. Existing uncommitted changes were preserved.

| Check | Result |
| --- | --- |
| Complete Laravel/Pest suite, in-memory SQLite | 325 passed; 3,246 assertions |
| Complete Laravel/Pest suite, isolated PostgreSQL database | 325 passed; 3,246 assertions |
| Shared API client | 12 passed |
| Shared authentication/session package | 9 passed |
| Web finance, routing, session and UI tests | 128 passed |
| JavaScript and TypeScript checks | All four client packages passed |
| Production web build | Passed |
| Expo Android JavaScript export | Passed; 680 modules |
| Expo iOS JavaScript export | Passed; 680 modules |
| `composer lint` | Passed |
| `composer rector:check` | Passed |
| `composer stan` | Passed at level 10 |
| Runtime OpenAPI contracts and generated documentation | Passed in both backend runs |
| Legible on the freshly generated specification | 100/100; 44 operations; zero errors or warnings |

The 474 distinct automated tests comprise 325 backend tests plus 149 client tests. Running the backend suite on two engines produced 799 automated test executions; this does not imply 799 different test cases.

## Browser verification

The browser checks used isolated headless Edge profiles, the existing local API/Vite servers, and a temporary Vite preview server for the production web build. Desktop checks used 1440 × 1000 pixels; mobile browser checks used 390 × 844 pixels.

| Browser run | Passed | Evidence |
| --- | --- | --- |
| Public pages, demo, authentication and private workspace | 32 | [General results](general-results.json) |
| Shared debt lifecycle across accounts | 9 | [Shared ledger results](linking-results.json) |
| Unified private/account reminders | 10 | [Reminder results](reminders-results.json) |
| Secure invitations and account settings | 7 | [Invitation results](invitations-results.json) |
| Built production web bundle | 26 | [Production results](production-results.json) |
| **Total** | **84** | [Combined result summary](results.json) |

There were zero uncaught JavaScript exceptions and zero unexpected browser HTTP errors. The private-workspace conflict deliberately returned 409. Wrong-account invitation access deliberately returned 403, and revoked invitations deliberately returned 410. Those responses are identified as expected in the evidence. API requests made by the harness also asserted their expected response statuses.

## Features exercised

| Feature area | Evidence and behavior checked |
| --- | --- |
| Public pages and navigation | Landing, login, registration, recovery/reset pages, missing-page handling, demo entry, direct links, browser history and missing records. These pages also loaded from the production bundle. |
| Authentication and security | Registration, real browser login/logout/session restoration, recovery and verification flows, token expiry and revocation, API key abilities, missing authentication/abilities, throttling, audit records, HTTPS, host checks and CORS. Recovery and verification delivery use test doubles. |
| Private workspace | Empty-account onboarding, demo separation, encrypted persistence, account isolation, revision conflicts and recovery, strict financial input, duplicate identifiers, invalid links and corrupt demo storage. A real stale browser save was rejected without overwriting newer data. |
| Private debts and payments | Create/edit, search/filter, partial/full payments, pending/confirmed/disputed evidence, overpayment and duplicate prevention, cancellation, archival and preservation of history. Receipt content validation and a real PNG serialization round trip passed. |
| Split expenses | Equal, custom, percentage and itemized splits, centavo rounding, adjustments, multiple payers, simplified transfers and prevention of double-counted obligations. All four forms have interaction tests. |
| Groups and goals | Group creation, member additions and duplicate validation, contribution goals, pledges and confirmation of received contributions separately from debt repayments. |
| Account search and identity | Verified-account selection, public names/usernames, exact verified-email search, stale search response handling, failed searches, private-data exclusion, unique identities and avatar validation. A public display-name change was saved through the real browser/API. |
| Shared debts | Both loan directions, participant consent, pending proposals excluded from balances, source record locks, preservation of earlier private payments and notes, payment reservations, disputes and creditor review. The live browser journey changed both balances from PHP 500 to PHP 300 after confirmation. |
| Secure manual-record invitations | Creation through the UI, wrong-account denial without revealing terms, sign-in returning to the intended invitation, explicit acceptance, remaining-balance transfer, replay without duplicate debt and revoked-link failure. Expiry and verified-email binding also have API tests. |
| Reminders | One list/composer for private and registered-account follow-ups, recipient eligibility, future manual drafts, persistence/reload, editing, exact personalized delivery, Sent history, retry identity, cooldown/deduplication, cancellation and failure feedback. Actual in-app recipient delivery and notification deep links passed. |
| Reports and exports | Payment-date reporting, pending-payment exclusion, amount filters, quoted CSV, spreadsheet formula protection, payment history and workspace encoding/decoding. |
| Settings and notifications | Private profile/payment instructions, reminder preferences, unread/read persistence, public identity changes, account switching and account isolation. Unconfigured browser push reports its deployment requirement. |
| Push and webhooks | Subscription validation, encrypted credentials, account reassignment, retry/deduplication, real library encryption/signing with mocked provider responses, expired tokens/receipt cleanup, signed webhooks, SSRF protection and delivery/retry policies. |
| Layout and resources | Primary desktop/mobile pages, broken-image checks, horizontal document overflow checks and reminder action containment. Screenshots were inspected. Mobile browser layout checks do not establish native device behavior. |

## Environment and cleanup

PHP and Composer commands used `C:\Users\User\.config\herd\bin\php85\php.exe`, explicitly approved by the user for this audit because the locked dependencies require PHP 8.5. The original AGENTS.md PHP 8.4 instruction was not changed. Windows cryptography tests used Herd's bundled OpenSSL configuration.

The PostgreSQL suite used a newly created database with a unique `untangph_qa_` name. That database was removed after the suite passed. The application's development database was not used for destructive test migrations.

Live browser scenarios used ten synthetic `example.test` accounts. Those accounts and their tokens, workspaces, shared debts/payments, invitations and notifications were removed afterward. Cleanup also checked matching queued jobs; none remained. Temporary Edge profiles were removed. Existing accounts were not modified, and no reminders were sent to existing users.

Documentation regenerated by the test suite was checked, then changes caused by generated examples were restored from a snapshot taken before the backend runs. No dependencies were installed or upgraded. Only this QA report and its evidence were added as lasting audit artifacts. Temporary harnesses and command logs remain under the ignored `.tmp/full-audit/` and `.tmp/full-audit-baseline/` directories.

## Remaining verification limits

- Physical Android/iOS operation, native SecureStore, operating-system permissions, background behavior, installation and signed release builds were not tested. Native exports passed; no emulator/device tooling was available for this audit.
- Real browser/APNs/FCM/Expo push delivery requires deployment credentials and device permissions. Automated provider tests use controlled HTTP responses; in-app delivery was verified against the local API.
- External inbox delivery and real third-party webhook destinations were not exercised. Their automated flows use fakes.
- The production Docker/Octane image could not be built or booted because Docker was unavailable. The built production web bundle was tested separately.
- Browser coverage is Edge/Chromium. Safari, Firefox, assistive-technology testing and load/stress testing remain outside this run.
- The UI identifies shared group membership, Plus subscriptions and automated account deletion/email changes as future functionality. Scheduled reminder dates remain manual follow-up dates and do not trigger automatic timed delivery. These are not counted as implemented capabilities.

Passing these checks supports the behaviors and environments listed above; it cannot guarantee every possible input, device or deployment.

![Desktop demo dashboard](dashboard-desktop.png)

![Mobile reminder history](reminders-mobile.png)

![Explicit invitation consent](invitation-consent.png)
