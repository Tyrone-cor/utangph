# Account linking verification — 15 November 2026

Implemented registered-account search and public identities, participant consent, authoritative shared balances and payments, recipient-only reminders, in-app notifications, secure manual-record invitations, and browser/Expo push subscriptions and delivery workers. Existing private workspace records remain intact and are linked only through an explicit action.

| Check | Result |
| --- | --- |
| Full Pest suite | 293 passed, 2,931 assertions |
| Client tests | 136 passed: 12 API, 9 auth, 115 web |
| TypeScript and JavaScript checks | All clients passed |
| Production web build | Passed |
| Expo Android and iOS exports | Passed |
| Composer lint / Rector check / PHPStan level 10 | Passed |
| Generated OpenAPI contract | All 44 operations documented; runtime checks include all 17 new operations |
| Legible | 100/100; zero errors or warnings |
| Dependency gate | All 161 packages trusted; eight newly added Composer packages reviewed and recorded with Vet |
| Real Edge / PostgreSQL workflow | Eight checks passed; zero JavaScript exceptions or unexpected HTTP errors |

The browser workflow selects a registered account by its unique username, creates a pending proposal, switches to the recipient account, accepts, submits a payment, switches back to the creditor, confirms receipt, and verifies identical remaining balances. It then delivers a contextual reminder to the debtor, checks isolation from an unrelated account, retries reminders concurrently, and opens the notification into the correct debt. The shared debt detail also fits a 390-pixel mobile viewport.

Pest coverage includes both loan directions, source-transfer locks and preservation of earlier private payments, duplicate client identifiers with changed terms, pending-payment reservations, disputes, invitation email verification/expiry/revocation, scoped read markers, encrypted device subscriptions, account switching, and expired provider tokens. The browser push test generates real VAPID/device keys and exercises actual payload encryption/signing against mocked HTTP responses. Expo tests verify the actual provider payload and delayed receipt cleanup. Web regression tests also cover separate intentional payments receiving new IDs and clearing confirmation state when another debt is opened.

PHP checks used the approved Herd PHP 8.5 executable. Windows cryptography checks used Herd's bundled `extras/ssl/openssl.cnf` through `OPENSSL_CONF`; setup instructions are in [account-linking.md](../../../account-linking.md).

Actual delivery through APNs, FCM, or a browser push provider remains a deployment/device verification step: this workspace has no deployment VAPID key pair, Expo project push credentials, or connected physical device. Push stays disabled by default and the UI explains missing configuration. In-app delivery was verified with the local API. Production image boot was not exercised because Docker is unavailable in this environment.

Synthetic database accounts, tokens, and temporary Edge profiles used by this run are removed after verification. Existing application data and the user's earlier uncommitted changes are preserved.

The machine-readable browser checks are in [results.json](results.json).

![Recipient reviews a proposed debt](proposal-recipient.png)

![Creditor sees the shared payment and remaining balance](creditor-ledger.png)

![Shared debt detail in a mobile browser viewport](linked-debt-mobile.png)
