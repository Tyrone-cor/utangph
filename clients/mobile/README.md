# UntangPH mobile

React Native + Expo SDK 58 + TypeScript. Run commands from the repository root:

```powershell
npm install
npm run dev:mobile
```

Copy `.env.example` to `.env` here and set `EXPO_PUBLIC_API_URL` for the actual device.
The default `10.0.2.2` host is for an Android emulator. Phones use the backend PC's LAN IP.
See [full stack setup](../../docs/full-stack-setup.md) for backend host and firewall configuration.

Auth uses the shared API/session packages and stores the token and expiry with Expo SecureStore.
The app validates a saved session with `/auth/me` before displaying the account. Registration,
password recovery, verification actions, and sign-out use the existing API. Recovery opens the
web reset form from email; return to the app to sign in with the new password.

`npm run build:mobile` exports Android and iOS JavaScript bundles. It does not create signed
installable binaries. Android emulation needs Android Studio; iOS simulation and local iOS
builds need macOS/Xcode. Production app links and signing identities require your own domains
and developer accounts.
