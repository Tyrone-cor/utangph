import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { ApiError, ApiProtocolError, ApiTimeoutError, createApiClient } from '../src/index.mjs';

let server;
let baseUrl;
const received = [];

before(async () => {
  server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    received.push({ path: request.url, method: request.method, headers: request.headers, body: text });
    if (request.url === '/v1/no-content') {
      response.writeHead(204).end();
    } else if (request.url === '/v1/unchanged') {
      response.writeHead(304, { ETag: '"revision-1"' }).end();
    } else if (request.url === '/v1/invalid') {
      response.writeHead(422, { 'Content-Type': 'application/problem+json', 'X-Request-Id': 'request-123' });
      response.end(JSON.stringify({
        type: 'https://apiguide.dev/errors/validation-failed', title: 'Validation Failed', status: 422,
        detail: 'The email field is required.', errors: { email: ['The email field is required.'] },
      }));
    } else if (request.url === '/v1/proxy-error') {
      response.writeHead(502, { 'Content-Type': 'text/html' }).end('<h1>Bad gateway</h1>');
    } else if (request.url === '/v1/broken-json') {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end('broken');
    } else if (request.url === '/v1/redirect') {
      response.writeHead(302, { Location: '/outside-api' }).end();
    } else if (request.url === '/v1/auth/logout') {
      response.writeHead(204).end();
    } else if (['/v1/auth/password/forgot', '/v1/auth/password/reset'].includes(request.url)) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ message: 'Request completed.' }));
    } else {
      response.writeHead(200, { 'Content-Type': 'application/json', ETag: '"revision-1"' });
      response.end(JSON.stringify({ data: { id: '01TESTUSERID', email: 'jane@example.test' } }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
});

after(async () => {
  const closed = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await closed;
});

test('uses the current token and locale on each request and preserves the API prefix', async () => {
  let token = 'first-token';
  const client = createApiClient({ baseUrl: `${baseUrl}/`, getToken: async () => token, getLocale: () => 'es' });
  await client.auth.me();
  assert.equal(received.at(-1).path, '/v1/auth/me');
  assert.equal(received.at(-1).headers.authorization, 'Bearer first-token');
  assert.equal(received.at(-1).headers['accept-language'], 'es');
  token = 'rotated-token';
  await client.auth.me();
  assert.equal(received.at(-1).headers.authorization, 'Bearer rotated-token');
});

test('omits browser cookies and rejects redirects in the fetch options', async () => {
  const client = createApiClient({ baseUrl, fetch: async (_url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return new Response(null, { status: 204 });
  } });
  await client.auth.logout();
});

test('public authentication calls send JSON without a previous bearer token', async () => {
  const client = createApiClient({ baseUrl, getToken: () => 'previous-session' });
  const input = { email: 'jane@example.test', password: 'example-password', device_name: 'web' };
  await client.auth.login(input);
  assert.equal(received.at(-1).method, 'POST');
  assert.equal(received.at(-1).headers.authorization, undefined);
  assert.equal(received.at(-1).headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(received.at(-1).body), input);
});

test('preserves caller-provided idempotency keys and validators', async () => {
  const client = createApiClient({ baseUrl });
  await client.auth.register({ name: 'Jane', email: 'jane@example.test', password: 'example-password' }, {
    idempotencyKey: 'one-logical-action',
  });
  assert.equal(received.at(-1).headers['idempotency-key'], 'one-logical-action');
  const result = await client.request('/unchanged', { headers: { 'If-None-Match': '"revision-1"' } });
  assert.equal(received.at(-1).headers['if-none-match'], '"revision-1"');
  assert.equal(result.body, null);
  assert.equal(result.response.status, 304);
  assert.equal(result.response.headers.get('etag'), '"revision-1"');
});

test('password recovery helpers keep credentials in JSON and do not read session tokens', async () => {
  const client = createApiClient({ baseUrl, getToken: () => assert.fail('Recovery must be public') });
  const result = await client.auth.forgotPassword('jane@example.test');
  assert.equal(result.message, 'Request completed.');
  assert.equal(received.at(-1).path, '/v1/auth/password/forgot');
  assert.deepEqual(JSON.parse(received.at(-1).body), { email: 'jane@example.test' });
  const reset = {
    email: 'jane@example.test', token: 'reset-token',
    password: 'example-password', password_confirmation: 'example-password',
  };
  await client.auth.resetPassword(reset);
  assert.equal(received.at(-1).path, '/v1/auth/password/reset');
  assert.equal(received.at(-1).headers.authorization, undefined);
  assert.deepEqual(JSON.parse(received.at(-1).body), reset);
});

test('handles empty logout and no-content responses without JSON parsing', async () => {
  const client = createApiClient({ baseUrl });
  assert.equal(await client.auth.logout(), undefined);
  const result = await client.request('/no-content');
  assert.equal(result.body, null);
});

test('keeps field errors and request IDs available to client error UIs', async () => {
  await assert.rejects(createApiClient({ baseUrl }).request('/invalid'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 422);
    assert.equal(error.message, 'The email field is required.');
    assert.deepEqual(error.problem.errors.email, ['The email field is required.']);
    assert.equal(error.requestId, 'request-123');
    return true;
  });
});

test('distinguishes non-JSON HTTP failures from malformed successful responses', async () => {
  const client = createApiClient({ baseUrl });
  await assert.rejects(client.request('/proxy-error'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 502);
    assert.equal(error.problem, null);
    return true;
  });
  await assert.rejects(client.request('/broken-json'), ApiProtocolError);
});

test('blocks paths outside the API before reading tokens or making requests', async () => {
  const client = createApiClient({ baseUrl, getToken: () => assert.fail('Token provider must not run') });
  const count = received.length;
  for (const path of ['https://example.test', '//example.test', '/../outside', '/%2e%2e/outside', '/auth/../../outside', '/auth/me#fragment', '/auth/me#']) {
    await assert.rejects(client.request(path), TypeError);
  }
  assert.equal(received.length, count);
});

test('does not follow a redirect outside the API', async () => {
  const client = createApiClient({ baseUrl, getToken: () => 'private-token' });
  const count = received.length;
  await assert.rejects(client.request('/redirect'), TypeError);
  assert.equal(received.length, count + 1);
  assert.equal(received.at(-1).path, '/v1/redirect');
});

test('passes cancellation and network failures through to callers', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(createApiClient({ baseUrl }).request('/auth/me', { signal: controller.signal }), {
    name: 'AbortError',
  });
  const failure = new TypeError('Offline');
  const client = createApiClient({ baseUrl, fetch: async () => { throw failure; } });
  await assert.rejects(client.auth.me(), (error) => error === failure);
});

test('rejects unsafe base URL configuration', () => {
  for (const url of ['file:///v1', 'https://user:secret@example.test/v1', 'https://example.test/v1?token=secret', 'https://example.test/v1#fragment', 'https://example.test/v1#']) {
    assert.throws(() => createApiClient({ baseUrl: url }), TypeError);
  }
});

test('times out an unresponsive native transport even if it ignores abort', async () => {
  let signal;
  const client = createApiClient({ baseUrl, timeoutMs: 30, fetch: async (_url, options) => {
    signal = options.signal;
    return new Promise(() => {});
  } });
  await assert.rejects(client.auth.login({ email: 'jane@example.test', password: 'example-password', device_name: 'phone' }), (error) => {
    assert.ok(error instanceof ApiTimeoutError);
    assert.equal(error.timeoutMs, 30);
    assert.match(error.message, /Check your connection/);
    return true;
  });
  assert.equal(signal.aborted, true);
});

test('keeps the timeout active until the response body finishes', async () => {
  const client = createApiClient({ baseUrl, timeoutMs: 30, fetch: async () => ({
    status: 200, ok: true, headers: new Headers({ 'Content-Type': 'application/json' }),
    text: () => new Promise(() => {}),
  }) });
  await assert.rejects(client.auth.me(), ApiTimeoutError);
});

test('does not issue a late write after an asynchronous token lookup times out', async () => {
  let provideToken;
  let requested = false;
  const client = createApiClient({ baseUrl, timeoutMs: 30,
    getToken: () => new Promise((resolve) => { provideToken = resolve; }),
    fetch: async () => { requested = true; return new Response(null, { status: 204 }); },
  });
  await assert.rejects(client.request('/example', { method: 'POST', body: { example: true } }), ApiTimeoutError);
  provideToken('token');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(requested, false);
});

test('settles caller cancellation promptly even if the transport ignores abort', async () => {
  const controller = new AbortController();
  let started;
  const fetching = new Promise((resolve) => { started = resolve; });
  const client = createApiClient({ baseUrl, fetch: async () => { started(); return new Promise(() => {}); } });
  const result = client.request('/auth/me', { signal: controller.signal });
  await fetching;
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
});

test('validates request deadline configuration', () => {
  for (const timeoutMs of [0, -1, NaN, Infinity, 1.5, 2147483648]) {
    assert.throws(() => createApiClient({ baseUrl, timeoutMs }), RangeError);
  }
});
