# Registered account reminders — 15 November 2026

The shared-debt reminder endpoint and debt-detail action were already present, but the main Reminders page only scheduled private follow-ups and offered copy-message controls. This made it difficult to find the action that actually notifies a registered debtor. Read-only inspection confirmed two verified local accounts and one acknowledged shared debt with an outstanding balance.

The Reminders page now includes **Send an account reminder**, with the recipient's public identity, debt description, outstanding balance, and a direct send button. Pending proposals explain the acceptance requirement, and settled debts disable payment reminders. Only debts for which the signed-in person is the creditor offer this action. Success and error states distinguish actual delivery from a private follow-up.

**Schedule private reminder** remains available for personal tasks. Its debt picker excludes shared debts, and its explanation directs users to account reminders when they want to notify another account. The existing shared-debt detail and native reminder actions continue to use the same protected API.

| Check | Result |
| --- | --- |
| Full Pest suite | 312 passed, 3,111 assertions |
| Client tests | 144 passed: 12 API, 9 auth, 123 web |
| JavaScript and TypeScript checks | All clients passed |
| Production web build | Passed |
| Composer lint / Rector dry run / PHPStan level 10 | Passed |
| Runtime OpenAPI contract tests | Passed |
| Legible | 100/100; zero errors or warnings |
| Edge and PostgreSQL browser workflow | Eight checks passed; zero JavaScript exceptions or HTTP errors |

New regression tests exercise both loan directions, verified creditor-to-debtor delivery, recipient isolation, unauthorized senders, pending/rejected/cancelled debts, cooldown deduplication, and sending again when the interval expires. Web tests verify sending directly from the Reminders page using the shared debt ID, no private workspace write for an account reminder, pending/settled and creditor eligibility, retryable errors, and excluding shared debts from the private reminder picker.

The browser workflow sends a reminder from the new page action, checks the recipient account's feed and contextual payload, repeats the send to confirm deduplication, checks pending-debt restrictions and mobile layout, switches to the debtor to open the notification into its debt, and verifies an unrelated account cannot access either record. See [results.json](results.json).

Checks used the approved Herd PHP 8.5 executable. Browser testing used three synthetic local accounts and two test debts; those accounts, tokens, debts, notifications, and temporary Edge profiles were removed afterward. No reminder was sent to an existing user by the audit. Actual device push-provider delivery requires deployment credentials and device permission; this run verified in-app delivery.

![Direct send action and delivery confirmation on the Reminders page](reminder-sent-desktop.png)

![Recipient receives the contextual reminder notification](recipient-reminder.png)

![Reminder actions fit a mobile browser](reminders-mobile.png)
