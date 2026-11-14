export class ApiError extends Error {
  constructor(response, problem = null) {
    super(typeof problem?.detail === 'string' ? problem.detail : `API request failed (${response.status}).`);
    this.name = 'ApiError';
    this.status = response.status;
    this.problem = problem;
    this.response = response;
    this.requestId = response.headers.get('X-Request-Id');
  }
}

export class ApiProtocolError extends Error {
  constructor(response) {
    super('The API returned an unexpected response body.');
    this.name = 'ApiProtocolError';
    this.response = response;
  }
}

function problemDetails(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body)
    && typeof body.type === 'string' && typeof body.title === 'string'
    && typeof body.status === 'number' ? body : null;
}

export function createApiClient({ baseUrl, getToken, getLocale, fetch: fetchImpl = globalThis.fetch }) {
  const base = new URL(baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.href.includes('#')) {
    throw new TypeError('baseUrl must be an HTTP(S) URL without credentials, query data or a fragment.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A fetch implementation is required.');
  }
  const basePath = base.pathname.replace(/\/+$/, '');

  async function request(path, options = {}) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('#')) {
      throw new TypeError('Use an API-relative path beginning with a single slash.');
    }
    const url = new URL(`${base.origin}${basePath}${path}`);
    if (url.origin !== base.origin || !url.pathname.startsWith(`${basePath}/`) || url.hash) {
      throw new TypeError('Request paths must stay within the configured API base URL.');
    }

    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    const token = options.authenticated === false ? null : await getToken?.();
    if (options.authenticated === false) {
      headers.delete('Authorization');
    } else if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const locale = await getLocale?.();
    if (locale) headers.set('Accept-Language', locale);
    if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey);
    if (options.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const method = (options.method ?? 'GET').toUpperCase();
    const response = await fetchImpl(url.href, {
      method,
      headers,
      credentials: 'omit',
      redirect: 'error',
      signal: options.signal,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    if ([204, 205, 304].includes(response.status) || (method === 'HEAD' && response.ok)) {
      return { body: null, response };
    }

    const mediaType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    const isJson = mediaType === 'application/json' || mediaType?.endsWith('+json');
    const text = await response.text();
    let body;
    if (isJson && text) {
      try { body = JSON.parse(text); } catch { /* Report malformed bodies through the response error below. */ }
    }

    if (!response.ok) throw new ApiError(response, problemDetails(body));
    if (body === undefined) throw new ApiProtocolError(response);
    return { body, response };
  }

  async function json(path, options) {
    const result = await request(path, options);
    if (result.body === null) throw new ApiProtocolError(result.response);
    return result.body;
  }

  return {
    request,
    auth: {
      register: (input, options = {}) => json('/auth/register', {
        ...options, method: 'POST', body: input, authenticated: false,
      }),
      login: (input, options = {}) => json('/auth/login', {
        ...options, method: 'POST', body: input, authenticated: false,
      }),
      me: (options = {}) => json('/auth/me', { ...options, method: 'GET' }),
      logout: async (options = {}) => {
        await request('/auth/logout', { ...options, method: 'POST' });
      },
      forgotPassword: (email, options = {}) => json('/auth/password/forgot', {
        ...options, method: 'POST', body: { email }, authenticated: false,
      }),
      resetPassword: (input, options = {}) => json('/auth/password/reset', {
        ...options, method: 'POST', body: input, authenticated: false,
      }),
    },
  };
}
