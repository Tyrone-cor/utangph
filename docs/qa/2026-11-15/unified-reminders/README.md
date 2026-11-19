# Unified reminder workflow — 15 November 2026

The Reminders page now uses one list and one scheduling modal for private follow-ups and registered-account reminders. The separate account reminder panel has been removed. Existing Scheduled, Sent, and Cancelled tabs, private message editing, tone selection, date selection, clipboard copy, manual completion, and cancellation remain available.

In **Schedule reminder**, choose **Registered UtangPH account**, search by public name, username, or exact verified email, select the verified recipient, and choose an accepted outstanding shared debt where that account owes you money. Compose a message of up to 2000 characters and save it. The reminder appears alongside private follow-ups. Choose **Send to account** when ready; the actual API receipt moves it to Sent. As requested, future dates remain manual follow-up dates and do not trigger automatic delivery.

Account drafts and receipt metadata are stored in the encrypted private workspace and survive reload. Existing reminders without account metadata retain their original meaning. The API derives the recipient from the shared debt, verifies both participants, validates the message, and preserves creditor, acceptance, balance, and hourly limits. A different message during cooldown remains an unsent draft. Stable request UUIDs and receipt recovery prevent a history-save retry from creating another notification. Personalized messages render as plain text alongside the canonical sender, remaining balance, description, and debt link.

| Check | Result |
| --- | --- |
| Full Pest suite | 325 passed, 3,246 assertions |
| Client tests | 149 passed: 12 API, 9 auth, 128 web |
| JavaScript and TypeScript checks | All clients passed |
| Production web build | Passed |
| Composer lint / Rector dry run / PHPStan level 10 | Passed |
| Generated API documentation and runtime OpenAPI contracts | Passed |
| Legible | 100/100; zero errors or warnings |
| Edge / PostgreSQL workflow | Ten checks passed; zero JavaScript exceptions or HTTP errors |

Backend regressions cover personalized Unicode and HTML-like plain text, encrypted payload storage, malformed and oversized messages, recipient mismatch, unverified participants, cooldown conflicts, persistent logical retries, backward-compatible standard messages, and optional workspace metadata. Web regressions cover one composer and list, verified-recipient selection, debt eligibility, future manual drafts, edited messages, actual send receipts, API errors, safe recovery after a failed history save, private follow-up preservation, and withholding actions until shared data is ready. The initial shared-data loading transition was corrected after browser verification found a transient eligibility gap.

The browser workflow searches for both an ineligible verified account and an eligible debtor, composes and saves a future-dated message, reloads it, edits and sends it, checks the sender's Sent history and the recipient's exact message, replays the request without another notification, checks mobile layouts, cancels an existing private follow-up, follows the recipient notification into its debt, and verifies isolation from an unrelated account. Mobile checks also verify that status badges and actions fit inside their cards and Sent reminders do not retain an open editor. See [results.json](results.json).

Checks used the approved Herd PHP 8.5 executable. Browser runs used synthetic accounts and debts only; those accounts, drafts, tokens, debts, notifications, and temporary Edge profiles were removed afterward. The audit did not send a reminder to an existing user. Browser testing confirmed in-app delivery; delivery through an actual push provider still depends on deployment credentials and device permissions.

![Private and account reminders in one list](unified-reminders-desktop.png)

![Searchable recipient and personalized message in the existing modal](account-reminder-composer.png)

![Personalized account reminder in Sent history](personalized-reminder-sent.png)

![The recipient receives the composed message and authoritative context](recipient-personalized-message.png)

![Unified reminders on a mobile browser](unified-reminders-mobile.png)
