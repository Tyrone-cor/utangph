# UtangPH web

React + TypeScript + Tailwind CSS, built with Vite. Run commands from the repository root:

```powershell
npm install
npm run dev:web
```

The app runs on port 5173. Vite proxies `/v1` to the Laravel API at `http://127.0.0.1:8000`.
Set `VITE_API_URL` to an absolute API URL to override this. Start the Laravel API and queue
worker first. See [full stack setup](../../docs/full-stack-setup.md).

Apply the workspace migration before using a signed-in account. This repository requires PHP
8.5; the implementation was verified with the user-authorized Herd PHP 8.5 executable:

```powershell
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan migrate
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan serve
```

The default page is the public landing page, featuring an actual dashboard screenshot, an
interactive bill-splitting example, and links into the existing Joaquin demo. The demo opens at
`/demo/dashboard`; its editable sample records stay in browser local storage under `utangph.demo.v1`.
Sign in from the demo badge or profile menu to use a separate server workspace. New accounts
start empty; sample data is never copied into their records.

The landing page and all four account entry pages share `src/public.css` and the dashboard’s
wallet logo. Demo entry needs no credentials and makes no authentication request. The hero
asset at `public/images/demo-dashboard.png` is a capture of the real demo, not a mockup.

## Typography

The interface uses a shared relative type scale in `src/styles.css`: 16px body text and
inputs, 14px secondary text and navigation, and 12px compact captions and badges at the
default browser font setting. Headings and financial totals use larger steps from the same
scale. Supporting text keeps its size across breakpoints; cards, transaction rows and form
columns reflow to make room.

## SPA routes

React Router's `BrowserRouter` owns page navigation and browser history. Signed-in pages are
`/dashboard`, `/utang`, `/groups`, `/reminders`, `/reports`, `/settings`, and `/plus`.
Details have stable URLs: `/utang/:debtId`, `/groups/:groupId`, and `/bills/:billId`.
Group and settings sections use `?tab=...`, so bookmarks and refreshes retain their selected tab.
The demo uses the same routes under `/demo`, with separate browser-only records.

`/login`, `/register`, `/forgot-password`, and `/reset-password` are account routes. Protected
links wait for session restoration, then redirect signed-out users to sign-in and return them
to the original internal URL on success. Unknown pages and unavailable private records show
separate not-found states. Password-reset token and email query parameters remain available
until a successful reset removes them.

Vite serves the SPA on direct page requests during development. In production, configure the
static host to fall back to `index.html` for frontend routes. Keep `/v1` routed to Laravel and
preserve API error responses. For example, with Nginx serving `clients/web/dist`:

```nginx
location /v1/ {
    proxy_pass http://127.0.0.1:8000;
}
location / {
    try_files $uri $uri/ /index.html;
}
```

See the [React Router routing documentation](https://reactrouter.com/start/declarative/routing).

## Financial workflows

- Create, search, filter, edit, cancel, and archive private debts; settled history is retained.
- Split bills equally, by custom amounts, percentages, or receipt items. Fees and discounts
  are proportional; multiple initial payers and centavo rounding reconcile exactly.
- Create private groups, choose expense participants, manage members, and track contribution
  goals. Pledges remain separate from money recorded as received.
- Record partial or full payments through GCash, Maya, bank transfer, cash, or other methods.
  Optional pending evidence leaves balances unchanged until the owner records confirmation.
- Prepare Taglish reminders, edit their messages and dates, copy them to another app, and
  record that you sent them. No read receipts or delivery claims are fabricated.
- Review current balances and period-filtered repayments, export CSV payment histories, and
  download the full workspace JSON from account settings.
- Manage profile photos, private payment instructions, preferences, notifications and search.

All monetary amounts use integer centavos. Group obligations enter the debt ledger once; the
dashboard's group expense card shows original shared spending, not a second receivable total.
The demo reconciles to ₱3,450 receivable, ₱850 payable, and ₱2,600 net after a ₱100 recorded
beach-trip repayment. Its three groups contain ₱5,200 in original shared expenses.

## Persistence and product boundaries

Authenticated workspaces use `GET /v1/workspace` and `PUT /v1/workspace`. The server derives
ownership from Sanctum, encrypts documents at rest, validates nested records and receipt MIME
types, independently recomputes bill splits, and atomically increments a revision. A stale tab
gets a 409 rather than overwriting newer records. API document keys use snake_case; the web
adapter preserves internal names and participant-keyed financial maps.

This implementation is private bookkeeping. Online group invitations, shared member accounts,
mutual debt acknowledgment and independent recipient payment confirmation are not implemented.
The UI labels these boundaries; an owner-recorded payment never claims independent verification.
Automatic reminder delivery, receipt scanning and paid Plus subscriptions are also unavailable.
Account email changes and deletion currently require the application administrator.

Sign-in, registration, reset-password forms, verification actions, and account refresh use the
real API. The token and expiry persist in `localStorage` across browser restarts, scoped to the configured
API URL. Reloading validates the saved token with `/auth/me` before opening the workspace.
Sign-out, expired tokens and revoked tokens clear the saved session. Closing the tab ends its
browser session; there is no refresh-token endpoint. Serve the production `dist` directory
with an SPA fallback to `index.html`, including for `/reset-password` email links.

`npm run build:web` type-checks and builds the app. `npm run check` checks all client packages.
`npm run test` runs the client, authentication, financial, serialization and interaction tests.
Laravel's Pest suite includes ownership isolation, stale writes, financial invariants, attachment
validation and runtime OpenAPI contracts. The generated API specification is checked with legible.
