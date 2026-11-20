const http = require("node:http");

// Metro is already reachable from the phone. Forward only API paths to the fixed local backend.
function createApiProxy({ port = 8000, timeoutMs = 20000 } = {}) {
    return (request, response, next) => {
        const pathname = (request.url || "").split("?")[0];
        if (pathname !== "/v1" && !pathname.startsWith("/v1/")) return next();

        const headers = { ...request.headers, host: `127.0.0.1:${port}` };
        for (const name of [
            "connection",
            "keep-alive",
            "proxy-authenticate",
            "proxy-authorization",
            "te",
            "trailer",
            "transfer-encoding",
            "upgrade",
            "forwarded",
            "x-forwarded-for",
            "x-forwarded-host",
            "x-forwarded-proto",
        ])
            delete headers[name];
        const upstream = http.request(
            {
                hostname: "127.0.0.1",
                port,
                path: request.url,
                method: request.method,
                headers,
            },
            (result) => {
                response.writeHead(result.statusCode || 502, result.headers);
                result.pipe(response);
                result.on("error", () => response.destroy());
            },
        );
        const timer = setTimeout(
            () => upstream.destroy(new Error("Local API timed out")),
            timeoutMs,
        );
        upstream.on("error", () => {
            if (response.headersSent) return response.destroy();
            response.writeHead(502, {
                "Content-Type": "text/plain; charset=utf-8",
            });
            response.end(
                "The local Laravel API is unavailable. Start it on port 8000 and try again.",
            );
        });
        response.on("close", () => {
            clearTimeout(timer);
            upstream.destroy();
        });
        request.on("aborted", () => upstream.destroy());
        request.pipe(upstream);
    };
}

function withApiProxy(middleware, options) {
    const proxy = createApiProxy(options);
    return (request, response, next) =>
        proxy(request, response, () => middleware(request, response, next));
}

module.exports = { createApiProxy, withApiProxy };
