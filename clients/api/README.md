# Shared API client

`@untangph/api-client` is a dependency-free ES module for the API's existing bearer-token flow.
It includes TypeScript declarations and uses Fetch, Headers, URL and AbortSignal from its host
runtime. Use it in a web app, a frontend server, or a native app with a compatible fetch runtime.
Client app scaffolding and token storage remain in the separate applications.

The [OpenAPI specification](../../public/docs/openapi.yaml) is the full API contract. Typed helpers
cover register, login, current user, logout, forgot password and reset password. `request<T>()`
handles the other endpoints. IDs stay strings and timestamps stay ISO 8601 strings.

## Use from another project

Install this local package from the client project's directory, adjusting the path:

```powershell
npm install C:/mobile-dev/untangph/clients/api
```

This package is private and is not published to a registry. It needs no build step. A native
app's bundler may need the linked package's directory included in its watched paths; configure
that in the client project. Run its integration checks on the actual device runtime.

```javascript
import { ApiError, createApiClient } from '@untangph/api-client';

let token = null;
const api = createApiClient({
  baseUrl: 'http://127.0.0.1:8000/v1',
  getToken: () => token,
  getLocale: () => 'en',
});

const session = await api.auth.login({
  email: 'jane@example.com',
  password: 'password123',
  device_name: 'web-browser',
});
token = session.meta.token;
const { data: user } = await api.auth.me();

try {
  await api.auth.me();
} catch (error) {
  if (error instanceof ApiError && error.status === 401) token = null;
  throw error; // Let the application's error UI handle it.
}

await api.auth.logout();
token = null;
```

Pass the base URL through the client's public environment configuration. Use
`http://10.0.2.2:8000/v1` for the Android emulator and the API host's LAN address for a physical
phone. See [client development](../../docs/client-development.md) for backend host and CORS settings.

`getToken` is called for every authenticated request and may return a promise. A mobile client
can read from its Keychain/Keystore adapter there. A browser can use memory. A frontend server
must create a client per user request or session; keep user credentials out of shared global state.
This package does not persist tokens, refresh them, or clear storage automatically. On failed
offline sign-out, clear the local session and explain that server revocation is still pending.

## Requests and responses

Paths begin with a single slash and are relative to the configured base, so `/auth/me` calls
`/v1/auth/me`. Absolute URLs, fragments and paths escaping the base are rejected before reading
the token. Requests omit browser cookies and use `redirect: 'error'` with the supplied fetch
implementation. Public auth helpers omit any previous session's bearer token.

Requests have a 15-second deadline covering token/locale lookup, the connection, and the complete
response body. A stalled transport is aborted and rejects with `ApiTimeoutError`, even if the
native fetch implementation does not settle after cancellation. Configure `timeoutMs` when
creating a client if your deployment needs a different deadline. Requests are never retried
automatically, so idempotency keys remain essential when retrying a write.

```typescript
import type { Resource, User } from '@untangph/api-client';

const { body, response } = await api.request<Resource<User>>('/auth/me', {
  headers: { 'If-None-Match': cachedEtag },
  signal: abortController.signal,
});

if (response.status === 304) {
  // Reuse the cached user. The response body is null.
} else {
  const user = body?.data;
  const etag = response.headers.get('ETag');
}
```

The generic method returns `{ body, response }`. A `204`, `205`, `304`, or successful `HEAD`
has a null body. `auth.me()` expects a JSON user response; use `request()` when sending an
`If-None-Match` header. JSON request bodies are serialized automatically. Custom content types,
such as `application/merge-patch+json`, can be passed in `headers`.

For a supported idempotent write, create a key once for the logical action and keep the same
key and payload if the user retries after a connection failure:

```javascript
const actionKey = crypto.randomUUID();
await api.auth.register({
  name: 'Jane', email: 'jane@example.com', password: 'password123', device_name: 'web-browser',
}, { idempotencyKey: actionKey });
```

There are no automatic retries. Handle `Retry-After`, cursor `Link` headers and ETag caches in
the application's data layer. Clear user-specific cached data on sign-out. Convert pagination
links to paths under the configured API base before calling this client.

## Errors

- `ApiError` is an HTTP error. Read `status`, `problem`, `requestId` and `response.headers`.
  Validation field messages are in `problem?.errors`. A non-JSON gateway error has a null problem.
- `ApiProtocolError` means a successful response had an unexpected or malformed JSON body.
- `ApiTimeoutError` means the request exceeded its deadline; the user can retry when connectivity returns.
- Fetch network errors, redirect failures and abort errors pass through to the caller unchanged.

The application decides what to display, whether to clear its session on `401`, and when to
allow retries. The client does not print request bodies, passwords or tokens.

## Validate changes

Node.js 22 or newer can run the package's checks with no dependency install:

```powershell
npm --prefix clients/api run check
npm --prefix clients/api test
```

Run those commands from the API repository. The tests start an isolated local HTTP server and
check authentication headers, URL boundaries, JSON errors, empty responses, validators,
idempotency keys, redirects and cancellation. They do not modify the Laravel database.
