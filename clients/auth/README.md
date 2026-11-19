# Shared sessions

`@untangph/auth` shares session behavior between the React and React Native clients. It exports
a `Session` controller, a `SessionStorage` interface, an in-memory storage adapter, stored-session
validation, and API error messages. `@untangph/auth/react` exports `AuthProvider` and `useAuth`.

The web app supplies tab-scoped `sessionStorage`. The mobile app supplies Expo SecureStore. Both apps use
the same login, register, restore, refresh, verification, expiry, and logout behavior. Offline
logout clears local credentials and reports that remote revocation did not complete. Stale
profile responses cannot restore a signed-out session. A storage write failure revokes the newly
issued token when the API remains reachable.

Run `npm test` and `npm run check` from the repository root. Keep platform storage APIs in the
apps, and keep this package independent of React Native and browser globals.
