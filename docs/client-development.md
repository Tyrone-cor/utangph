# Web and mobile clients

This repository is the shared Laravel API for independently built web, iOS and Android apps.
Clients use `/v1` and the same Sanctum bearer-token flow. The generated contract is
[`public/docs/openapi.yaml`](../public/docs/openapi.yaml); the browsable reference is
`/docs/index.html` when the API is running.

The React/Tailwind web app is in `clients/web` and the React Native/Expo app is in `clients/mobile`.
See [full stack setup](full-stack-setup.md) for installing the workspace, starting both clients,
and connecting Laravel to PostgreSQL.

The [shared JavaScript/TypeScript client](../clients/api/README.md) provides reusable authentication
helpers and request handling for these separate projects. It has no runtime dependencies or build step.

## Run the backend

The committed dependencies require PHP 8.5 and the extensions checked by Composer. On Windows,
run PHP and Composer through Herd PHP 8.5 after aligning any workspace-specific runtime instruction:

```powershell
$projectPhpDirectory = 'C:\Users\User\.config\herd\bin\php85'
$projectPhp = Join-Path $projectPhpDirectory 'php.exe'
$projectComposer = 'C:\ProgramData\ComposerSetup\bin\composer.phar'
$env:PATH = $projectPhpDirectory + ';' + $env:PATH
& $projectPhp -v
& $projectPhp $projectComposer check-platform-reqs --lock
```

Keep Composer's platform checks enabled. Updating `PATH` in this terminal also gives Composer's
child processes the same Herd runtime.

Once the runtime satisfies the lock, install the committed dependencies and initialize the API:

```powershell
Copy-Item .env.example .env # Only on a fresh checkout without a .env.
& $projectPhp $projectComposer install
& $projectPhp artisan key:generate
# Create the PostgreSQL database first; see full-stack-setup.md.
& $projectPhp artisan migrate
& $projectPhp artisan serve --host=0.0.0.0 --port=8000
```

Run `& $projectPhp artisan queue:work --queue=push,default --tries=4` in a second terminal
for push alerts, verification and reset mail, and webhooks. A worker consuming only `default`
does not process push alerts. Complete [mobile push setup](../clients/mobile/PUSH_SETUP.md)
before testing remote phone notifications.
The log mailer writes mail to `storage/logs/laravel.log`. Use
`& $projectPhp artisan schedule:work` when developing webhook delivery retention.
Binding to `0.0.0.0` makes the development API reachable from devices on your network.

The development server preserves `TEMP`, `TMP`, and `TMPDIR` for PHP's request-body buffering.
If PHP reports that it cannot create a temporary file, check that these variables point to a
writable directory and restart `artisan serve` after correcting them. On Windows, losing these
variables can make PHP fall back to the unwritable `C:\Windows` directory; larger workspace saves
then arrive without `revision` or `state` and return `422` even though the client sent both.

## Addresses and environment settings

Give each client its own public API base URL, including `/v1`. Client environment variables are
build configuration and must contain no backend credentials, `APP_KEY`, or user tokens.

| Client | Example API base URL | Backend configuration |
| --- | --- | --- |
| Browser on this PC | `http://127.0.0.1:8000/v1` | Allow the frontend's origin in `CORS_ALLOWED_ORIGINS` |
| Android emulator | `http://10.0.2.2:8000/v1` | Add `10.0.2.2` to `TRUSTED_HOSTS` |
| iOS simulator on a Mac hosting the API | `http://127.0.0.1:8000/v1` | Use the Mac's API host; a simulator cannot run on this Windows PC |
| Physical phone, or a simulator on another computer | `http://192.168.1.20:8000/v1` | Replace the address with this PC's LAN IP and add it to `TRUSTED_HOSTS` |
| Production | `https://api.example.com/v1` | Configure production security and explicit frontend origins |

Android's `10.0.2.2` is an alias for the development host's loopback interface. See
[Android emulator network addresses](https://developer.android.com/studio/run/emulator-networking-address).
On a physical phone, `localhost` points to the phone. The phone and API host need network
connectivity, and Windows Firewall must allow the development port. Native debug builds may
need a platform-specific exception for local HTTP; release builds should use HTTPS.

An example local backend configuration for a phone and a web frontend is:

```dotenv
APP_URL=http://192.168.1.20:8000
TRUSTED_HOSTS=localhost,127.0.0.1,10.0.2.2,192.168.1.20
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://localhost:8081
FRONTEND_PASSWORD_RESET_URL=http://192.168.1.20:3000/reset-password
```

`APP_URL` must be reachable by whoever opens emailed links. Keep the API's configured host,
scheme and port when following signed verification links. Restart the queue worker after
configuration changes; clear cached configuration with `& $projectPhp artisan config:clear`
if you previously cached it.

The example environment allows `localhost` and `127.0.0.1` origins on ports 3000, 5173 and 8081.
Existing `.env` files need these settings copied explicitly. CORS matches exact origins,
including scheme and port, with no path or trailing slash. Native HTTP clients are not subject
to browser CORS; a browser or embedded web view is. Host validation still applies to all clients.

## Authentication

1. Send JSON to `POST /v1/auth/register` or `POST /v1/auth/login`. Include `device_name` such as
   `web-browser`, `ios-app` or `android-app` to make tokens recognizable in the user's token list.
2. Read the user from `data`, the token from `meta.token` and its expiry from `meta.expires_at`.
3. Send `Authorization: Bearer <token>` and `Accept: application/json` on protected requests.
4. Restore the current user with `GET /v1/auth/me`. On `401`, clear the local session and ask the
   user to sign in again. The API has no refresh-token endpoint; do not retry invalid credentials.
5. Sign out with `POST /v1/auth/logout`, then clear the local token. A `204` has no JSON body.
   If the device is offline, clear local state and tell the user server revocation has not completed.

The existing API issues expiring personal access tokens, including when called from a browser.
The supplied web app uses persistent `localStorage` so browser restarts can restore the session;
the native app uses a platform-backed Keychain/Keystore adapter. Browser scripts can access
`localStorage`. For HttpOnly browser credentials, a frontend server can keep the API token
server-side and authenticate the browser with a secure cookie, or use Sanctum's cookie flow.
Long-lived API keys are intended for integrations rather than interactive app sessions.

This API's current flow does not use Sanctum session cookies. Browser fetch calls should use
`credentials: 'omit'`. Adding Sanctum's first-party cookie flow is a separate authentication change:
it needs session login/logout, CSRF protection, credentialed CORS and corresponding tests. Laravel
recommends that flow for a first-party SPA sharing a top-level domain with its API; see
[Sanctum authentication](https://laravel.com/docs/13.x/sanctum#spa-authentication).

## A browser request

This example uses the existing bearer-token API and keeps the token in memory:

```javascript
const apiBaseUrl = 'http://127.0.0.1:8000/v1';
let token = null;

async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method,
    credentials: 'omit',
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'en',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // A 304 means reuse the representation cached for this user and ETag.
  if (response.status === 204 || response.status === 304) {
    return { payload: null, response };
  }

  const payload = await response.json();
  if (!response.ok) {
    if (response.status === 401) token = null;
    throw Object.assign(new Error(payload.detail ?? 'Request failed'), {
      status: response.status, problem: payload, response,
    });
  }

  return { payload, response };
}

const { payload: session } = await apiRequest('/auth/login', {
  method: 'POST',
  body: { email: 'jane@example.com', password: 'password123', device_name: 'web-browser' },
});
token = session.meta.token;
const { payload: currentUser } = await apiRequest('/auth/me');
```

Use paths under this configured API base when attaching a bearer token. Keep network failures
and non-JSON proxy errors distinct from API problem responses in the application's error UI.

## Email links

Set `FRONTEND_PASSWORD_RESET_URL` to the full URL of the client's reset form, for example
`https://app.example.com/reset-password`. The queued notification appends URL-encoded `token`
and `email` query parameters and preserves any existing query data. The destination comes from
server configuration. A request cannot choose another destination.

The form reads these query parameters and submits `token`, `email`, `password` and
`password_confirmation` as JSON to `POST /v1/auth/password/reset`. Only that POST validates the
reset token. Keep the reset page's query data out of analytics and request logs.

Leave the setting empty to retain the API reset link, which returns token and email as JSON.
For mobile, the configured HTTPS page can be an associated Universal Link / Android App Link
that opens the app, with a web reset form as a fallback. Domain association and app link handling
belong in the client application. Production requires HTTPS for this setting when it is present.

Verification emails continue to contain the API's expiring signed verification URL. Opening it
verifies the account and returns a JSON confirmation. Return to the app and call `/v1/auth/me`
to update `email_verified_at`; configuring the password reset form does not change verification.

## Response handling shared by all clients

| Response | Client behavior |
| --- | --- |
| `401` | Clear expired or revoked authentication and sign in again |
| `403` | Explain the missing permission; signing in repeatedly will not grant an ability |
| `422` | Display field messages from the problem's `errors` object |
| `429` | Respect `Retry-After` before another attempt |
| `204` | Complete the action without parsing a body |
| `304` | Reuse the user's cached representation for the ETag |
| `412` / `428` | Fetch the current representation and its validators before offering to resubmit a write |

Errors use `application/problem+json`. Branch on stable `type` or status, display translated
`detail`, and capture `X-Request-Id` for support. `Accept-Language` selects `en` or `es`.
User IDs are string ULIDs; dates are ISO 8601 strings. Collection endpoints use cursor pagination:
follow the documented `Link` relation instead of inventing page numbers. Validate link destinations
against the configured API origin before forwarding credentials.

Generate an `Idempotency-Key` once per logical write on endpoints that support it, and reuse it
when retrying the same body after a connection failure. New actions need new keys. An endpoint's
reference lists its headers; do not automatically retry every POST. Preserve ETags exactly,
including quotes, for `If-None-Match` and `If-Match`. Clear user-specific caches on sign-out.

Browser clients can read `ETag`, `Link`, `Retry-After`, `WWW-Authenticate`, `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, `X-Request-Id` and the other headers in `config/cors.php`. A disallowed
origin receives no CORS permission; this is separate from authentication or authorization.

## Verify an integration

Run the backend quality checks in [`AGENTS.md`](../AGENTS.md) using the approved PHP runtime.
The focused integration coverage is in `CorsTest`, `AuthRecoveryTest`, `AuthTokenTest` and
`ProductionSecurityChecksTest`. Before shipping a client, exercise register, login, `/auth/me`,
logout, expired tokens, a validation error, password reset, verification and a retried write.
See [Security](security.md) and [Deployment](deployment.md) for production settings.
