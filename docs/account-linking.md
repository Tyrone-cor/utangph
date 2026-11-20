# Account-linked debts and notifications

Registered accounts have a private username, a separate public display name, and one profile photo used throughout UtangPH. Only the owner can access their username through their authenticated profile and account settings; search, shared debts, invitations, and reminders do not expose it. Previously stored reminder usernames are discarded when loading the workspace. Upload the photo in **Account settings → My profile** or **Your account identity**; both save paths update the same account photo shown in search, activity and shared ledgers. Removing the photo clears it throughout the application. Search accepts a public display name prefix of at least three characters, or an exact verified email, ignoring case. Usernames and `@username` handles are not searchable. The signed-in account is excluded. Results contain display names, the profile photo, and email verification status, never usernames, email addresses, phone numbers, private profile fields, notes, or payment accounts. Registered accounts awaiting verification appear by public name with an explanation and cannot be selected for linking. Exact email lookup still requires a verified email. Shared debt creation and acceptance require verified accounts; web account settings offer verification email resend and status refresh actions.

In **Add utang**, select the actual account, confirm the intended person using their display name and photo or an exact verified email lookup, and send a proposal. The creator chooses whether they lent or borrowed. The selected counterparty must accept before either account balance changes. Both participants then read one authoritative record. Debtor payment submissions reserve the amount while awaiting creditor review; only confirmed receipts reduce the balance. Creditors can record money already received. Payment UUIDs and reference hashes prevent accidental duplicate writes, and row locks serialize competing transitions and payment reservations.

The creditor can send a reminder only for an acknowledged debt with money outstanding. Its recipient is always the debt's debtor account. The in-app entry includes sender, remaining balance, description, and the debt URL. Repeated sends within 60 minutes return the existing notification. Device push is queued after the financial transaction commits. Permissions, disabled subscriptions, invalid devices, and provider failures do not remove in-app notifications.

The web app uses one **Reminders** list with Scheduled, Sent, and Cancelled tabs. Open **Schedule reminder**, keep **Private follow-up / manual contact** or choose **Registered UtangPH account**, search for a verified recipient, and select an accepted shared debt where that account owes you money. The same modal keeps the tone controls, editable message, copy action, and date picker. Account reminder messages support up to 2000 plain-text characters; the recipient also sees the sender, authoritative remaining balance, and debt link.

Scheduling saves a private draft. Dates are manual follow-up dates and never trigger automatic account delivery. Choose **Send to account** on a scheduled account reminder when ready; only a confirmed API receipt moves it to Sent. Private reminders retain Copy message, I've sent this, Edit, and Cancel actions. The shared debt detail's compose action opens this same modal. Pending, settled, unrelated, and debtor-owned debts are excluded from account delivery choices.

Account drafts and delivery receipts are stored in the encrypted workspace with optional recipient/debt metadata; older private reminders continue to load without it. The server derives the recipient from the shared debt and checks both accounts' current verification when sending, so stored draft metadata never grants notification permission. Stable request UUIDs allow retries and recovery when sending succeeds but saving history fails. Sending a different message during the hourly cooldown returns a conflict and keeps the draft rather than claiming the new text was delivered.

## Existing private records and manual contacts

Choose **Manual / unregistered contact** when there is no registered account. Such records stay private and cannot deliver recipient notifications. Existing manual records are never matched automatically by name or email.

Open a manual record to explicitly select a registered account or create an invitation bound to the intended recipient's email. Invitations expire after seven days, can be revoked, and store only a token hash and an encrypted recipient email. The recipient must sign in, verify that exact email, review the terms, and accept. Share invitation URLs privately; the application does not automatically email these links.

Linking transfers only the remaining balance. The original private payments, notes, attachments, and history remain in the owner's workspace. The server prevents financial edits to a reserved source and permanently protects a transferred source from being reused. A rejected or withdrawn proposal releases an untransferred source. The web client excludes a transferred source from active totals and preserves it unchanged on later private workspace saves, including after cancellation. Its history is available from the owner's shared debt detail.

## Deployment

Profile photos accept JPEG, PNG and WebP images up to 5 MB (5,242,880 bytes). Apply the public-avatar column expansion and profile-photo synchronization migrations when upgrading an existing database. The synchronization migration repairs existing workspace uploads without requiring another upload; an existing account photo takes precedence if the two older copies differ. It leaves other profile and ledger fields private. Photo changes through public account settings advance the workspace revision, so a stale tab cannot restore an older picture. The production image sets `post_max_size=16M` to accommodate the base64 photo and workspace JSON; configure the same request limit in Herd and any reverse proxy when serving the app outside that image. PHP also needs a writable temporary directory to read larger JSON request bodies; configure `sys_temp_dir` if the default directory is inaccessible.

Run the additive migrations using the Herd PHP version compatible with the installed dependencies. Existing workspaces remain intact. The username backfill assigns stable `u_<user ULID>` identifiers; it does not publish private profile data or create shared debts. Set `FRONTEND_URL` to the public HTTPS web client. Existing login tokens must be renewed by signing in again to receive the new least-privilege abilities.

Keep a queue worker running alongside the API. Use a real queued connection in production so retries and delayed Expo receipt checks run at their scheduled times:

On this Windows Herd installation, set `OPENSSL_CONF` to Herd's bundled `extras/ssl/openssl.cnf` before starting PHP workers, generating VAPID keys, or running Pest directly. `php artisan test` finds this file beside the running Herd PHP executable automatically when `OPENSSL_CONF` is unset, before starting the test worker; an explicit configuration is preserved:

```powershell
$env:OPENSSL_CONF = 'C:\Users\User\.config\herd\bin\php85\extras\ssl\openssl.cnf'
```

```powershell
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan migrate --force
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan queue:work --queue=push,default --tries=4
```

### Browser push

Generate one VAPID key pair using the installed library's `Minishlink\WebPush\VAPID::createVapidKeys()`. Store the private key only in server deployment secrets; keep the same pair across releases. Configure `WEB_PUSH_ENABLED=true`, `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, and `WEB_PUSH_SUBJECT` with an operator contact. The [Web Push library documentation](https://github.com/web-push-libs/web-push-php#authentication-vapid) describes the keys.

Serve the web client over HTTPS (localhost is usable for development) and include `/push-sw.js` in the build. The settings action requests browser permission, registers the service worker, and binds that browser subscription to the current account. Disabling push or signing out removes the subscription. A browser shared by different accounts has only one active recipient. The worker opens the debt URL, which still requires account authentication and participant authorization.

The backend permits HTTPS endpoints on the configured push-provider host allowlist. It rechecks public DNS addresses and pins the verified address on every send; redirects are disabled. Browser keys and Expo tokens are encrypted at rest. Successful delivery records prevent repeated queue processing from resending an already accepted notification, and browser tags use the notification ID. As with push providers generally, a connection lost after provider acceptance can make the outcome uncertain; transport delivery cannot guarantee exactly once display.

### Expo mobile push

The mobile app's [push setup guide](../clients/mobile/PUSH_SETUP.md) covers Firebase client
configuration, EAS FCM v1/APNs credentials, build checks, device permissions and local workers.
New push jobs use the `push` queue (`PUSH_QUEUE`); workers must consume it as well as the default
queue used for mail and webhooks.

Set `EXPO_PUBLIC_EAS_PROJECT_ID` in the mobile build environment, configure Android FCM v1 and iOS APNs credentials for that EAS project, and build with the included `expo-notifications` plugin. Follow Expo's [push setup guide](https://docs.expo.dev/push-notifications/push-notifications-setup/). Remote push requires a compatible development or production build; Expo Go is not a remote-push test target for this SDK.

Enable `EXPO_PUSH_ENABLED=true` on the backend. If Expo enhanced push security is enabled, set the matching `EXPO_PUSH_ACCESS_TOKEN` in server secrets. The device permission action creates the Android notification channel, requests permission, obtains an Expo token for the configured project, and registers it with the API. The mobile app refreshes its subscription when tokens change, removes it before sign-out, and opens push responses into its authenticated shared debt review. In-app notifications, search, proposals, acknowledgement, cash payment submission and review, and creditor reminders are also available in the mobile account screen.

The queue checks Expo tickets and delayed receipts, disables `DeviceNotRegistered` tokens, and retries temporary failures with backoff. See Expo's [sending notifications documentation](https://docs.expo.dev/push-notifications/sending-notifications/). A successful ticket means accepted by Expo, not proven display on the device.

## Verification

Automated Pest workflows cover both loan directions, public search privacy, consent, unrelated accounts, duplicate retries with changed terms, overpayment reservations, disputes, source transfers and locks, invitation identity/expiry/revocation, recipient-only reminders, scoped read markers, encrypted subscriptions, device reassignment, and mocked provider delivery/receipt cleanup. All 17 operations have authentication and ability tests and runtime OpenAPI contract coverage.

Web tests cover account selection, explicit identity confirmation, manual fallback, pending totals, pagination, invitation return paths, source preservation, and cancellation without balance resurrection. A real headless Edge flow also exercises two local accounts against PostgreSQL. Device exports validate JavaScript builds; actual APNs/FCM and browser-provider delivery still requires configured deployment credentials and physical-device/browser permission testing.
