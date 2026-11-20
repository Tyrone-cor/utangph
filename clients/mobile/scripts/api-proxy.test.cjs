const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createServer } = require("node:http");
const { after, before, test } = require("node:test");
const { withApiProxy } = require("./api-proxy.cjs");

let backend, metro, baseUrl;
const received = [];
before(async () => {
    backend = createServer(async (request, response) => {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        received.push({
            url: request.url,
            method: request.method,
            headers: request.headers,
            body: Buffer.concat(chunks).toString(),
        });
        if (request.url === "/v1/slow") return;
        response.writeHead(401, {
            "Content-Type": "application/problem+json",
            "X-Request-Id": "proxy-test",
        });
        response.end(
            JSON.stringify({
                type: "about:blank",
                title: "Unauthorized",
                status: 401,
            }),
        );
    });
    backend.listen(0, "127.0.0.1");
    await once(backend, "listening");
    const middleware = withApiProxy(
        (request, response, next) => {
            if (
                request.url === "/status" ||
                request.url.startsWith("/index.bundle")
            )
                return response.end("Metro route");
            next();
        },
        {
            port: backend.address().port,
            timeoutMs: 100,
        },
    );
    metro = createServer((request, response) =>
        middleware(request, response, () => {
            response.writeHead(404);
            response.end("Fallback route");
        }),
    );
    metro.listen(0, "127.0.0.1");
    await once(metro, "listening");
    baseUrl = `http://127.0.0.1:${metro.address().port}`;
});
after(async () => {
    for (const server of [metro, backend]) {
        const closed = once(server, "close");
        server.close();
        server.closeAllConnections();
        await closed;
    }
});

test("forwards API methods, bodies, query strings, and authentication to the fixed local backend", async () => {
    const input = { email: "test@example.test", password: "test-password" };
    const response = await fetch(`${baseUrl}/v1/auth/login?example=1`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer test",
            "Idempotency-Key": "retry-1",
            "X-Forwarded-Host": "untrusted.example",
        },
        body: JSON.stringify(input),
    });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("x-request-id"), "proxy-test");
    assert.equal((await response.json()).status, 401);
    assert.deepEqual(JSON.parse(received.at(-1).body), input);
    assert.equal(received.at(-1).url, "/v1/auth/login?example=1");
    assert.equal(
        received.at(-1).headers.host,
        `127.0.0.1:${backend.address().port}`,
    );
    assert.equal(received.at(-1).headers.authorization, "Bearer test");
    assert.equal(received.at(-1).headers["idempotency-key"], "retry-1");
    assert.equal(received.at(-1).headers["x-forwarded-host"], undefined);
});
test("leaves Metro's bundle and development routes alone", async () => {
    const count = received.length;
    for (const path of ["/status", "/index.bundle?platform=android"]) {
        assert.equal(await (await fetch(baseUrl + path)).text(), "Metro route");
    }
    assert.equal(received.length, count);
});
test("preserves Metro's next callback for unmatched routes", async () => {
    const response = await fetch(`${baseUrl}/v1-other`);
    assert.equal(response.status, 404);
    assert.equal(await response.text(), "Fallback route");
    assert.equal(
        await (await fetch(`${baseUrl}/status`)).text(),
        "Metro route",
    );
});
test("returns an error instead of hanging if the backend stops responding", async () => {
    const response = await fetch(`${baseUrl}/v1/slow`);
    assert.equal(response.status, 502);
    assert.match(await response.text(), /Laravel API is unavailable/);
});
