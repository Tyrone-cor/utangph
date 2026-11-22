# Full stack setup

The Laravel backend serves both independently running clients. PostgreSQL is accessed only by
Laravel. Database credentials belong in the backend `.env`; `VITE_*` and `EXPO_PUBLIC_*` settings
are public values bundled into the apps.

## Requirements

- Node.js 22.13 or newer on a supported Expo Node release line, and npm.
- PHP 8.5 with `pdo_pgsql` and the other extensions required by Composer.
- PostgreSQL 17 or newer, either installed locally or through Docker Compose.
- Expo Go or an Android emulator for mobile development. iOS simulators require macOS/Xcode.

This workspace's PHP 8.5 runtime is `C:\Users\User\.config\herd\bin\php85\php.exe`.
The session owner approved using it in place of the earlier PHP 8.4 instruction. Keep Composer's
platform checks enabled; these locked dependencies require PHP 8.5.

## PostgreSQL and Laravel

On a fresh checkout only, copy the example environment:

```powershell
Copy-Item .env.example .env
```

The backend defaults are:

```dotenv
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=untangph
DB_USERNAME=untangph
DB_PASSWORD=untangph
FRONTEND_PASSWORD_RESET_URL=http://localhost:5173/reset-password
```

The sample password is for local development. Use unique credentials in deployed environments.
For an existing PostgreSQL installation, create the `untangph` database and an owning app role;
set the matching connection details in `.env`. Use a separate `untangph_test` database for tests.

Alternatively, from the repository root, start the supplied PostgreSQL 18 container:

```powershell
docker compose up -d --wait postgres
```

Compose reads the backend database settings and persists data in its named volume. Do not start
it on port 5432 if an installed PostgreSQL service already uses that port. Change `DB_PORT` to
an available port, such as 5433, when running both. Stop the container with
`docker compose stop postgres`; this preserves its data. PostgreSQL initialization settings only
apply to an empty volume. Changing credentials later also requires changing the database role.

Install the backend and run migrations:

```powershell
$projectPhpDirectory = 'C:\Users\User\.config\herd\bin\php85'
$projectPhp = Join-Path $projectPhpDirectory 'php.exe'
$projectComposer = 'C:\ProgramData\ComposerSetup\bin\composer.phar'
$env:PATH = $projectPhpDirectory + ';' + $env:PATH
& $projectPhp $projectComposer install
& $projectPhp artisan key:generate # Fresh checkout only; keep an existing APP_KEY.
& $projectPhp artisan config:clear
& $projectPhp artisan migrate
& $projectPhp artisan serve --host=0.0.0.0 --port=8000
```

In a second terminal, run the queue worker using the same PHP executable:

```powershell
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan queue:work --queue=push,default --tries=4
```

Push alerts use the `push` queue; verification mail, password reset mail and webhooks use `default`.
The worker above consumes both. The default log mailer writes delivered messages to
`storage/logs/laravel.log`; configure an SMTP provider for real inbox delivery.
Mobile push also requires the Firebase/APNs credentials and a signed app build described in
[mobile push setup](../clients/mobile/PUSH_SETUP.md).

## Web app

From the repository root:

```powershell
npm install
Copy-Item clients/web/.env.example clients/web/.env # Fresh checkout only.
npm run dev:web
```

Open `http://localhost:5173`. `VITE_API_URL` defaults to the page's origin plus `/v1`;
the Vite development server proxies that path to `http://127.0.0.1:8000`.
The backend already allows localhost and 127.0.0.1 origins on port 5173. Set explicit origins
and HTTPS URLs for deployment. Configure the static host to serve `index.html` for application
paths, including `/groups/:groupId`, `/utang/:debtId` and `/reset-password`. React Router
manages SPA navigation, Back/Forward history, and protected-route redirects. Keep `/v1` API
requests directed to Laravel instead of the HTML fallback. See the [web route and hosting
notes](../clients/web/README.md#spa-routes).

The web app uses the existing bearer-token API and saves the token and expiry in persistent
`localStorage`, keyed by the API URL. Restarting the browser restores and validates the session with
`/auth/me` before displaying the workspace. Sign-out or invalid/expired credentials clear the
saved session. Browser scripts can access this storage; for deployments that require HttpOnly
credentials, use Sanctum's cookie/CSRF flow or a frontend server that holds API tokens.
Native persistence remains in SecureStore. There is no refresh-token endpoint; expired sessions
require sign-in again.

## Mobile app

In another terminal at the repository root:

```powershell
Copy-Item clients/mobile/.env.example clients/mobile/.env # Fresh checkout only.
npm run dev:mobile
```

Open the project in Expo Go with its QR code, or run `npm run android` with an emulator installed.
The app uses Expo SDK 58. Use an Expo Go version compatible with that SDK, or a development build.

Set `EXPO_PUBLIC_API_URL` to an address reachable by the actual device:

| Target | API URL |
| --- | --- |
| Android emulator | `http://10.0.2.2:8000/v1` |
| Physical phone | `http://YOUR_PC_LAN_IP:8000/v1` |
| iOS simulator, backend running on the same Mac | `http://127.0.0.1:8000/v1` |

For a phone, add the PC's LAN IP to backend `TRUSTED_HOSTS`, allow port 8000 in Windows Firewall,
and use the same network. Set `APP_URL` to the reachable API address for signed verification
links. Set `FRONTEND_PASSWORD_RESET_URL` to the reachable web app's `/reset-password` URL so a
phone can open the recovery form. Native app-link associations can be added after production
domains are chosen. The current recovery flow opens the web form, then the user returns to the app.
Restart Expo and the queue worker after relevant environment changes. `localhost` on a phone
means the phone itself. A tunnel for Expo's development server does not expose the Laravel API.

Release builds must point to an HTTPS API. Local HTTP access in custom native debug builds may
need Android/iOS transport exceptions; keep any exceptions limited to development builds.

## Automatic startup in VS Code on Windows

Open the repository root (`C:\mobile-dev\untangph`) in VS Code. These files configure the
development terminals:

- [`.vscode/tasks.json`](../.vscode/tasks.json): four independent tasks that run on folder open,
  each with its own dedicated terminal and a single running instance per VS Code window.
- [`.vscode/start-dev-service.ps1`](../.vscode/start-dev-service.ps1): Windows PowerShell 5.1
  launcher with the Herd PHP 8.5 path and a lock for each service in this checkout.
- [`.vscode/settings.json`](../.vscode/settings.json): reconnect tasks on window reload and
  disable terminal process revival on a fresh VS Code launch, when automatic tasks start them.

The tasks launch concurrently, with these working directories and commands:

| Terminal | Working directory | Command |
| --- | --- | --- |
| Dev: Laravel server | Repository root | `& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan serve` |
| Dev: Web server | `clients/web` | `npm.cmd run dev` |
| Dev: Laravel queue worker | Repository root | `& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan queue:work --queue=push,default --tries=3` |
| Dev: Expo mobile server | `clients/mobile` | `npx.cmd expo start --dev-client --port 8082` |

### One-time setup

1. Complete the backend and client dependency/environment setup above. Ensure PostgreSQL is
   running and Node/npm are on Windows `PATH`. The launcher uses the exact Herd PHP 8.5 path
   above; edit `$projectPhp` in the launcher if that installation moves.
2. Stop any copies of these commands you already started manually. The launcher's locks cover
   processes started through this launcher; they cannot detect an independently launched server
   or queue worker.
3. Trust this project if VS Code opens it in Restricted Mode. Open the Command Palette
   (`Ctrl+Shift+P`), run **Tasks: Manage Automatic Tasks**, and select **Allow Automatic Tasks**.
   You can also select **Allow** when VS Code first prompts about this folder's automatic tasks.
4. Close and reopen the project folder. The four `Dev:` terminal tabs start automatically.

VS Code requires a trusted workspace and automatic-task permission, as described in its
[automatic tasks documentation](https://code.visualstudio.com/docs/debugtest/tasks#_control-automatic-task-execution).
No extension or global PowerShell execution-policy change is required: tasks launch Windows
PowerShell directly with `-NoProfile -ExecutionPolicy Bypass`, scoped to each task process.

### Monitoring, stopping, and restarting

Use **View > Terminal** (`Ctrl+backtick`) and select a `Dev:` terminal tab to view its logs. The
processes remain in their task terminals while the folder is open. Reloading the VS Code window
reconnects running background tasks. Closing the project/window terminates its tasks; opening
the folder again starts them afresh. A task that exits or crashes can be restarted with
**Tasks: Run Task** and its `Dev:` label. There is no automatic crash-restart loop.

Use **Tasks: Terminate Task** to stop a service, or focus its terminal and press `Ctrl+C`.
Rerunning the task reuses its dedicated terminal. A second launch for the same service and
checkout exits with an "already running" message, including from another VS Code window.
Locks are held under `.tmp/vscode-dev`; Windows releases each lock when its launcher exits,
so leftover `.lock` files do not need to be deleted.

Expo starts in development-client mode: install a compatible development build on your device
or emulator (see the [mobile guide](../clients/mobile/README.md)). The automated Laravel server
uses the requested default loopback address; use the LAN binding described above when connecting
a physical phone. The automated queue command consumes both the `push` and `default` queues with
three tries, so device notifications, email and webhooks are processed after reopening the project.
If `PUSH_QUEUE` is customized, update the launcher's queue arguments to match.

## Shared code and checks

The npm workspace links `@untangph/api-client` and `@untangph/auth` directly into both apps.
`clients/auth` handles storage adapters, token expiry, restoration, remote revocation, and stale
responses after sign-out. The web adapter preserves sessions across browser restarts; native
storage uses SecureStore. Both have focused tests.

```powershell
npm run check
npm test
npm run build:web
npm run build:mobile
```

The web build is in `clients/web/dist`; mobile exports are in `clients/mobile/dist/android`
and `clients/mobile/dist/ios`. Mobile exports validate JavaScript bundles; signed store binaries
still require platform tooling and signing credentials. No EAS account or signing identity is
configured by this starter.

Run the backend checks in `AGENTS.md` with the approved Herd runtime. Local Pest tests default
to isolated in-memory SQLite. To exercise the PostgreSQL schema and queries as CI does, point
only the test process at the separate test database:

```powershell
$env:DB_CONNECTION = 'pgsql'
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '5432'
$env:DB_DATABASE = 'untangph_test'
$env:DB_USERNAME = 'untangph'
$env:DB_PASSWORD = 'untangph'
& 'C:\Users\User\.config\herd\bin\php85\php.exe' artisan test
```

Use a dedicated terminal for this command and close it afterward so these overrides do not
affect the API server. The test suite resets the selected database. Never point it at development
or production data.
