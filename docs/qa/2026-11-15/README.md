**UtangPH functional audit — 15 November 2026**

The completed checks pass: **336 automated tests and 31 browser checks**. The audit added 37 regression cases and fixed four groups of reproducible defects. This is evidence for the tested paths and environments, not a guarantee that every possible input, device or deployment works.

The existing uncommitted application changes were preserved. No dependencies were added or upgraded. PHP commands used the user-approved Herd PHP 8.5 executable because the locked dependencies reject PHP 8.4.

| Check | Result |
| --- | --- |
| Complete Laravel/Pest suite | 211 passed; 1,693 assertions; isolated in-memory SQLite |
| Shared API client | 12 passed |
| Shared authentication/session package | 9 passed |
| Web finance, routing, session and UI tests | 104 passed, including 21 new interaction regressions |
| Additional workspace API regressions | 16 passed; included in the Laravel total |
| Headless Edge browser | 31 passed; zero uncaught JavaScript exceptions or unexpected HTTP errors |
| `npm run check` | Passed for every client package |
| `npm run build:web` | Passed |
| `npm run build:mobile` | Android and iOS JavaScript exports passed |
| `composer lint` | Passed |
| `composer rector:check` | Passed |
| `composer stan` | Passed at level 10 |
| `legible check public/docs/openapi.yaml` | Score 100; 27 operations; zero errors or warnings |

The live browser checks used the existing local Vite and Laravel servers. A separate Edge profile held the demo records. A synthetic `example.test` account exercised the real PostgreSQL API; that account, its tokens and its workspace were removed after verification. Existing development accounts and records were not edited.

**Defects fixed**

| Reproduced behavior | Change and regression evidence |
| --- | --- |
| The API accepted duplicate group member names, goal IDs and contribution IDs/references, and reminder/notification links to missing records. | Workspace validation now rejects ambiguous identifiers and dangling links with 422. Tests verify that rejection neither creates a workspace nor overwrites a previously saved revision. |
| Financial fields and the workspace version accepted numeric strings. Some balance checks then skipped values that were not PHP integers. | Persisted version and monetary fields now use strict integer validation. Five regression cases reject string values in version, debt, payment, goal and contribution fields. |
| A successful debt cancellation left its confirmation prompt open, preventing the next archive action until the dialog was reopened. | Confirmation state clears when the saved debt changes. The UI test completes cancellation and archival in one journey. |
| An incomplete stored demo document such as `{"version":1,"debts":[]}` caused a blank page. | Demo loading now applies the existing document shape checks and falls back to fresh sample data. Both an interaction test and a real browser check verify recovery. |

The lasting regression files are [feature-audit.test.tsx](../../../clients/web/test/feature-audit.test.tsx) and [WorkspaceIntegrityTest.php](../../../tests/Feature/Workspace/WorkspaceIntegrityTest.php).

**Coverage exercised**

| Feature area | Verification |
| --- | --- |
| Public and account pages | Landing page, login, registration, recovery and reset pages; interactive landing example; demo entry; direct links, browser history and missing-record states. |
| Authentication | API registration and login, abilities, token expiry/revocation, restoration, logout, recovery, verification and security audit behavior. Real browser sign-in, restoration and sign-out also passed. Recovery/verification delivery is covered with test doubles. |
| Private workspace | Empty-account onboarding, separation from demo data, authenticated persistence, encryption, account isolation, revision increments and stale-write rejection. A real browser conflict returned the expected 409 without overwriting records. |
| Debts | Creation, editing, search, amount filters, cancellation, archival and preservation of payment history. |
| Splits | Equal, custom, percentage and itemized calculations; fees, discounts, multiple payers, centavo rounding, transfer simplification and prevention of double-counted obligations. All four split forms have interaction coverage. |
| Payments and evidence | Partial/full payments; pending, confirmed and disputed states; duplicate references/IDs, overpayment rejection, date validation, rejected mismatched receipt MIME types and a genuine PNG receipt round trip. |
| Groups and goals | Group creation, adding members, duplicate names, contribution goal creation, pledges, receipt confirmation and separation of contributions from debt repayments. |
| Reminders | Scheduling, editing messages/dates, manual completion/cancellation, due prompts, saved preferences and clipboard failure feedback without false delivery claims. |
| Reports and exports | Date-based repayment totals, pending-payment exclusion, original-debt date separation, CSV quoting/formula protection, payment history and workspace serialization round trips. |
| Settings and notifications | Profile edits, payment instructions, removal confirmation, saved reminder preferences and persisted unread counts. |
| API infrastructure | Existing tests cover problem details, localization, CORS, HTTPS enforcement, host checks, rate limits, idempotency, request IDs, webhook validation/delivery/retries and runtime OpenAPI contracts. |
| Browser layout and resources | 13 desktop page checks at 1440 × 1000 and nine mobile page checks at 390 × 844. The mobile checks found no horizontal document overflow. |

**Limits and unavailable functionality**

- Actual Android/iOS device behavior, SecureStore on hardware, native permissions and signed store builds were not exercised. JavaScript exports and TypeScript checks passed; no Android emulator tooling was available, and iOS simulation requires macOS.
- The full database-isolated Pest suite ran on SQLite. Live authentication and workspace journeys passed on PostgreSQL, but the dedicated `untangph_test` database was absent, so the complete PostgreSQL suite was not run.
- The production Docker/Octane image build and boot were not run because Docker was unavailable.
- External inbox delivery and real third-party webhook endpoints were not exercised. Their automated tests use fakes. No real payment provider transaction was attempted; the application is a private bookkeeping ledger.
- Browser verification used Edge/Chromium. Firefox, Safari, assistive technology and load/stress behavior remain outside this audit.
- As stated in the application and its README, online invitations/shared member accounts, mutual debt acknowledgement, independent recipient payment verification, automatic reminder delivery, receipt scanning, paid Plus subscriptions and self-service account deletion/email changes are not implemented. They cannot be counted as working live features.

**Browser evidence**

The per-check results, including the deliberately induced stale-write 409, are in [browser-results.json](browser-results.json).

![Desktop demo dashboard](dashboard-desktop.png)

![Mobile demo dashboard](dashboard-mobile.png)

![Authenticated PostgreSQL workspace with synthetic audit data](authenticated-workspace.png)

For repeatable automated coverage, run `npm test`, `npm run check`, the web/mobile build scripts and all five backend checks from `AGENTS.md`. Use `C:\Users\User\.config\herd\bin\php85\php.exe` for PHP and Composer in this environment, as approved for this audit. The temporary browser harness is under `.tmp/qa/`; it is intentionally excluded from version control.
