# Registered account search fix — 15 November 2026

The search returned no results because it excluded every account with an unverified email. Both existing local accounts were unverified. Signup also assigns generated `u_<ULID>` usernames, and the previous query searched only usernames rather than the names entered at registration.

Search now matches public display names and username prefixes, ignoring case and surrounding whitespace. A leading `@` searches usernames only. Registered accounts awaiting verification appear with `email_verified: false` and an explanation; clients prevent selecting them for a proposal. Both participants must still verify their email before creating or accepting shared debts. Exact email lookup remains restricted to verified email addresses. Search excludes the signed-in account and does not reveal email addresses, private workspace profiles, or private legal names when a separate public display name is set.

The web picker waits for a successful response before reporting no matches, separates errors from empty results, and ignores stale responses. Both clients explain verification requirements. Web settings provide verification email resend and status refresh actions, with controls that fit narrow screens.

| Check | Result |
| --- | --- |
| Full Pest suite | 306 passed, 3,023 assertions |
| Client tests | 141 passed: 12 API, 9 auth, 120 web |
| JavaScript and TypeScript checks | All clients passed |
| Composer lint / Rector dry run / PHPStan level 10 | Passed |
| Generated API documentation and runtime contract tests | Passed |
| Legible | 100/100; zero errors or warnings |
| Production web build | Passed |
| Expo Android and iOS JavaScript exports | Passed |
| Local Edge and PostgreSQL checks | Seven passed; zero JavaScript exceptions or HTTP errors |

Regression tests cover unverified accounts with generated handles, name and handle normalization, explicit handle lookup, hidden private names, exact verified email matching, literal wildcard escaping, malformed/short queries, self exclusion, and refusing to link an unverified recipient. Web tests cover verification status, debounce and error states, stale requests, and verification actions.

The browser checks exercise public-name lookup, disabled unverified results, the sender verification gate, settings actions, uppercase `@username` lookup, a successful verified proposal, and mobile layouts. The machine-readable results are in [results.json](results.json).

After cleanup, a read-only check called the corrected request/controller against the two original local accounts. Both lookup cases (the other account's name and username) returned the intended account; both original accounts remained unverified.

PHP checks used the approved Herd PHP 8.5 executable. Browser checks used four synthetic local accounts; those accounts, their tokens and proposals, and temporary Edge profiles were removed afterward. No existing user's verification status or saved ledger was changed. Verification email delivery was mocked in automated tests; no email was sent to an existing user. Native exports validate the mobile build, not a physical-device runtime.

![Registered name search finds an account awaiting verification](unverified-account-found.png)

![Search result in a mobile browser](account-search-mobile.png)

![Verification actions fit mobile settings](verification-settings-mobile.png)
