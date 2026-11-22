import type { Session } from "@untangph/auth";

// Existing feature journeys start with a PIN-enabled account and a real in-memory unlock.
export function pinTransport(transport: typeof fetch): typeof fetch {
    return async (url, options) => {
        if (String(url).endsWith("/auth/pin/verify"))
            return Response.json({
                data: { has_pin: true },
                meta: {
                    unlock_token: "fixture-unlock",
                    expires_at: "2099-01-01T00:00:00Z",
                },
            });
        if (String(url).endsWith("/auth/pin/unlock"))
            return new Response(null, { status: 204 });
        return transport(url, options);
    };
}
export async function unlockFixture(session: Session): Promise<void> {
    await session.verifyPin("123456");
}
