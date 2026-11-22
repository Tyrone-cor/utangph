import { describe, expect, it, vi } from "vitest";
import { Session, createMemoryStorage, parseStoredSession } from "../src/index";
import type { SessionStorage, StoredSession } from "../src/index";

const user = {
    id: "01JTESTUSER",
    name: "Jane",
    email: "jane@example.test",
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const saved: StoredSession = {
    token: "test-token",
    expiresAt: "2099-01-01T00:00:00Z",
};
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

function store(initial: StoredSession | null = null) {
    let value = initial;
    const storage: SessionStorage = {
        read: vi.fn(async () => value),
        write: vi.fn(async (next) => {
            value = next;
        }),
        clear: vi.fn(async () => {
            value = null;
        }),
    };
    return { storage, current: () => value };
}

describe("client sessions", () => {
    it("releases a stalled session restore after the deadline and keeps saved credentials for retry", async () => {
        vi.useFakeTimers();
        try {
            const { storage, current } = store(saved);
            const transport = vi
                .fn<typeof fetch>()
                .mockImplementationOnce(() => new Promise(() => {}))
                .mockResolvedValueOnce(json({ data: user }));
            const session = new Session(
                storage,
                "https://api.example.test/v1",
                transport,
            );
            const restoring = session.restore();
            await vi.advanceTimersByTimeAsync(15000);
            await restoring;
            expect(session.getSnapshot()).toMatchObject({
                status: "anonymous",
                user: null,
            });
            expect(session.getSnapshot().message).toContain("15 seconds");
            expect(current()).toEqual(saved);
            await session.restore();
            expect(session.getSnapshot().status).toBe("authenticated");
        } finally {
            vi.useRealTimers();
        }
    });

    it("restores a securely saved token and validates it with the API", async () => {
        const { storage } = store(saved);
        const transport = vi.fn<typeof fetch>(async () => json({ data: user }));
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            transport,
        );
        await Promise.all([session.restore(), session.restore()]);
        expect(transport).toHaveBeenCalledTimes(1);
        expect(
            new Headers(transport.mock.calls[0][1]?.headers).get(
                "Authorization",
            ),
        ).toBe("Bearer test-token");
        expect(session.getSnapshot()).toMatchObject({
            status: "authenticated",
            user,
        });
    });

    it("clears expired credentials before making a request", async () => {
        const { storage, current } = store({
            ...saved,
            expiresAt: "2000-01-01T00:00:00Z",
        });
        const transport = vi.fn<typeof fetch>();
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            transport,
        );
        await session.restore();
        expect(transport).not.toHaveBeenCalled();
        expect(current()).toBeNull();
        expect(session.getSnapshot().status).toBe("anonymous");
    });

    it("clears revoked credentials on restoration", async () => {
        const { storage, current } = store(saved);
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            async () =>
                json(
                    {
                        type: "unauthorized",
                        title: "Unauthorized",
                        status: 401,
                    },
                    401,
                ),
        );
        await session.restore();
        expect(current()).toBeNull();
        expect(session.getSnapshot().status).toBe("anonymous");
    });

    it("keeps saved credentials on a temporary network failure and permits restoration again", async () => {
        const { storage, current } = store(saved);
        const transport = vi
            .fn<typeof fetch>()
            .mockRejectedValueOnce(new TypeError("Offline"))
            .mockResolvedValueOnce(json({ data: user }));
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            transport,
        );
        await session.restore();
        expect(current()).toEqual(saved);
        await session.restore();
        expect(session.getSnapshot().status).toBe("authenticated");
    });

    it("persists login credentials before publishing the signed-in user", async () => {
        const { storage, current } = store();
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            async () =>
                json({
                    data: user,
                    meta: { token: saved.token, expires_at: saved.expiresAt },
                }),
        );
        await session.login({
            email: user.email,
            password: "secret-password",
            device_name: "test",
        });
        expect(current()).toEqual(saved);
        expect(session.getSnapshot().user).toEqual(user);
    });

    it("preserves a registration idempotency key for API retries", async () => {
        const transport = vi.fn<typeof fetch>(async () =>
            json({
                data: user,
                meta: { token: saved.token, expires_at: saved.expiresAt },
            }),
        );
        const session = new Session(
            createMemoryStorage(),
            "https://api.example.test/v1",
            transport,
        );
        await session.register(
            {
                name: user.name,
                email: user.email,
                password: "secret-password",
                pin: "012345",
                pin_confirmation: "012345",
            },
            "logical-action-1",
        );
        expect(
            new Headers(transport.mock.calls[0][1]?.headers).get(
                "Idempotency-Key",
            ),
        ).toBe("logical-action-1");
    });

    it("signs out locally and explains failed remote revocation while offline", async () => {
        const { storage, current } = store(saved);
        const transport = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(json({ data: user }))
            .mockRejectedValueOnce(new TypeError("Offline"));
        const session = new Session(
            storage,
            "https://api.example.test/v1",
            transport,
        );
        await session.restore();
        await session.logout();
        expect(current()).toBeNull();
        expect(session.getSnapshot()).toMatchObject({
            status: "anonymous",
            user: null,
        });
        expect(session.getSnapshot().message).toContain("could not revoke");
    });

    it("does not resurrect the user when an in-flight refresh finishes after sign-out", async () => {
        let finish!: (response: Response) => void;
        const transport = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(json({ data: user }))
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        finish = resolve;
                    }),
            )
            .mockResolvedValueOnce(new Response(null, { status: 204 }));
        const session = new Session(
            store(saved).storage,
            "https://api.example.test/v1",
            transport,
        );
        await session.restore();
        const refreshing = session.refresh();
        await vi.waitFor(() => expect(transport).toHaveBeenCalledTimes(2));
        await session.logout();
        finish(json({ data: user }));
        await refreshing;
        expect(session.getSnapshot()).toMatchObject({
            status: "anonymous",
            user: null,
        });
    });

    it("rejects corrupt saved sessions", () => {
        for (const value of [
            "broken",
            "{}",
            '{"token":"","expiresAt":null}',
            '{"token":"x","expiresAt":"invalid"}',
        ])
            expect(parseStoredSession(value)).toBeNull();
        expect(parseStoredSession(JSON.stringify(saved))).toEqual(saved);
    });
});
