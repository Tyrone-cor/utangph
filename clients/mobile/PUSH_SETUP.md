# Mobile push setup

The app registers an Expo push token with the signed-in account. Laravel queues alerts after
committing shared debt, payment, and account-reminder changes. Expo forwards visible alerts to
Android FCM / iOS APNs, so the app does not need to stay open. Tapping an alert opens its debt
after authentication and marks the notification read. Personal workspace reminder drafts remain
manual; this change does not send them automatically.

Registered-account reminders use the same push pipeline for immediate and scheduled sends. Run
`php artisan schedule:work` and a persistent `queue:work --queue=push,default` worker; the scheduler
checks due reminders every minute. A recipient can be offline and the sender can close either app.
The in-app notification remains available even when device push is disabled or unavailable.
Expo requests omit the short one-hour expiry and use the providers' default offline retention
instead; see [Expo's delivery and TTL documentation](https://docs.expo.dev/push-notifications/sending-notifications/).

## Android: one-time Firebase and Expo setup

1. In the [Firebase console](https://console.firebase.google.com/), create or choose a project.
   Add an Android app with the exact package name **`com.untangph.app`**.
2. Download that Android app's **`google-services.json`**. For local builds, place it at
   **`clients/mobile/google-services.json`**, which Git ignores and `app.config.js` picks up.
   For EAS cloud builds, upload the same Android client file as a **File** environment variable
   named **`GOOGLE_SERVICES_JSON`** with **Secret** visibility. Assign it to each EAS environment
   you build from (`development`, `preview`, or `production`). Use the FCM service-account key
   only in EAS Credentials as described below.
3. In Firebase **Project settings → Service accounts**, generate the FCM v1 service-account key.
   In Expo/EAS, select the existing project `9134f6ba-64ca-4f73-aee5-032ecc3d0622` and Android app
   identifier `com.untangph.app`. Under **Credentials → FCM V1 service account key**, upload it.
   Both files must come from the same Firebase project. Keep the private key in EAS credentials;
   do not put it in the app bundle, Git, or chat. The interactive CLI equivalent is:

   ```powershell
   cd clients/mobile
   npx eas-cli credentials --platform android
   ```

4. Check and rebuild the app:

   ```powershell
   npm run push:check
   npx eas-cli build --profile development --platform android
   ```

   The EAS pre-install hook also runs this check. A missing file or mismatched package fails
   early with a setup message. The check cannot inspect private FCM credentials stored in EAS.
   Install the resulting development APK; remote Android push cannot be tested in Expo Go.
5. Sign in. Use **Stay in the loop → Enable device notifications**, or **More → Your account →
   Push notifications**, and grant the phone permission. That panel confirms registration,
   shows permission problems, and supports explicit opt-out. Existing permission grants are
   re-registered on sign-in, foregrounding and token rotation. Explicit opt-out persists.

See Expo's [FCM v1 setup](https://docs.expo.dev/push-notifications/fcm-credentials/) and
[push setup guide](https://docs.expo.dev/push-notifications/push-notifications-setup/).

## iPhone

Configure the APNs key and provisioning profile in EAS credentials for `com.untangph.app`,
then build with `--platform ios`. The notifications plugin enables the APNs entitlement.
Visible remote alerts do not require a background JavaScript task or a Firebase iOS plist.
On iOS, provisional permission can receive quiet notifications; phone settings control sound
and alert presentation. Use a signed development or production build for end-to-end testing.

## Laravel server and worker

Server environment:

```dotenv
EXPO_PUSH_ENABLED=true
PUSH_QUEUE=push
# Needed only when enhanced push security is enabled in the Expo project:
EXPO_PUSH_ACCESS_TOKEN=
```

Keep the Expo access token in backend secrets only. The existing API endpoints store device
tokens encrypted and reassign the same device on account switches. The app removes the device
subscription before sign-out while retaining the notification preference for the next sign-in.

After changing server configuration, clear cached config and restart workers. This repository's
locked dependencies require PHP 8.5; PHP 8.5 was explicitly authorized for this push task:

```powershell
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan config:clear
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan queue:work --queue=push --sleep=3 --tries=4 --timeout=30
```

The `push` worker processes notification fanout, per-device deliveries and delayed receipt checks.
Keep the existing default worker for email and webhooks. Alternatively, a production worker can
consume both queues with `queue:work --queue=push,default`. If `PUSH_QUEUE` is customized, use that
name in the worker command. Restart existing default workers on deployment to pick up routing.
Previously queued push jobs on the old default queue finish there; new jobs use the push queue.

Alerts use Android channel `debts`, high priority, a default sound and stable notification tags.
The visible preview is shortened to stay within provider payload limits; the complete message
remains in the in-app feed. Temporary send failures retry with backoff. Expo tickets are checked
after 15 minutes; expired devices are disabled and safe credential error codes are logged.
Provider acceptance is not a guarantee of display: device settings, connectivity and OS policy
still apply. See [Expo delivery guidance](https://docs.expo.dev/push-notifications/sending-notifications/).

## End-to-end verification

Use two verified accounts and two devices/browsers. Enable push on the receiving phone, put the
app in the background, then create a new shared debt proposal from the other account. Verify
the OS alert, tap it, and review the exact debt. Repeat with a payment and a creditor reminder.
Test a fully closed app, permission denial/re-enabling in phone settings, explicit opt-out,
sign-out and switching accounts. Android force-stop and OS quiet modes can suppress delivery.

Automated tests cover permission states, registration deadlines, token rotation, account changes,
opt-out persistence, foreground retries, notification taps, queue routing, provider payloads,
long Unicode messages, receipts and configuration validation. Actual provider delivery still
requires the Firebase/APNs credentials and an installed signed build.
