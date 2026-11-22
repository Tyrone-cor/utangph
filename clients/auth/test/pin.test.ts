import { describe, expect, it, vi } from "vitest";
import { Session, createMemoryStorage, pinError } from "../src/index";

const user = {
    id: "pin-user",
    name: "Ana",
    email: "ana@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const saved = { token: "bearer", expiresAt: null };
const grant = {
    data: { has_pin: true },
    meta: { unlock_token: "unlock-one", expires_at: "2099-01-01T00:00:00Z" },
};
const problem = (status: number, type: string) =>
    Response.json({ status, type, title: "PIN required" }, { status });
async function fixture(hasPin = true) {
    const storage = createMemoryStorage();
    await storage.write(saved);
    const fetcher = vi.fn<typeof fetch>(async (url, options) => {
        if (String(url).endsWith("/auth/me"))
            return Response.json({ data: { ...user, has_pin: hasPin } });
        if (String(url).endsWith("/auth/pin/unlock"))
            return new Response(null, { status: 204 });
        if (String(url).endsWith("/workspace")) {
            if (
                new Headers(options?.headers).get("X-PIN-Token") !==
                grant.meta.unlock_token
            )
                return problem(
                    423,
                    "https://utangph.com/problems/pin-verification-required",
                );
            return Response.json({ data: { private: true } });
        }
        return Response.json(grant);
    });
    const session = new Session(
        storage,
        "https://api.example.test/v1",
        fetcher,
    );
    await session.restore();
    return { storage, session, fetcher };
}

describe("PIN session security", () => {
    it("requires a fresh PIN on restoration and stores only the sign-in token", async () => {
        const { session, storage, fetcher } = await fixture();
        expect(session.getSnapshot().pinStatus).toBe("locked");
        await session.verifyPin("012345");
        expect(session.getSnapshot().pinStatus).toBe("unlocked");
        await session.api.request("/workspace");
        expect(
            new Headers(fetcher.mock.calls.at(-1)?.[1]?.headers).get(
                "X-PIN-Token",
            ),
        ).toBe("unlock-one");
        expect(await storage.read()).toEqual(saved);
        const reopened = new Session(
            storage,
            "https://api.example.test/v1",
            fetcher,
        );
        await reopened.restore();
        expect(reopened.getSnapshot().pinStatus).toBe("locked");
        expect(
            new Headers(fetcher.mock.calls.at(-1)?.[1]?.headers).has(
                "X-PIN-Token",
            ),
        ).toBe(false);
    });

    it("requires setup for legacy accounts and accepts only the server unlock result", async () => {
        const { session, storage, fetcher } = await fixture(false);
        expect(session.getSnapshot().pinStatus).toBe("setup");
        await session.setupPin({ pin: "012345", pin_confirmation: "012345" });
        expect(session.getSnapshot()).toMatchObject({
            pinStatus: "unlocked",
            user: { has_pin: true },
        });
        expect(
            JSON.parse(String(fetcher.mock.calls.at(-1)?.[1]?.body)),
        ).toEqual({ pin: "012345", pin_confirmation: "012345" });
        expect(await storage.read()).toEqual(saved);
    });

    it("discards unlocks immediately on backgrounding and refuses late verification responses", async () => {
        const { session, fetcher } = await fixture();
        await session.verifyPin("123456");
        let finish!: (response: Response) => void;
        fetcher.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finish = resolve;
                }),
        );
        const pending = session.verifyPin("123456");
        await vi.waitFor(() => expect(finish).toBeDefined());
        session.lock();
        expect(session.getSnapshot().pinStatus).toBe("locked");
        finish(Response.json(grant));
        await pending;
        expect(session.getSnapshot().pinStatus).toBe("locked");
        await expect(session.api.request("/workspace")).rejects.toMatchObject({
            status: 423,
        });
    });

    it("keeps the gate closed for incorrect PINs and lockouts", async () => {
        const { session, fetcher } = await fixture();
        fetcher.mockResolvedValueOnce(problem(422, "validation-failed"));
        await expect(session.verifyPin("999999")).rejects.toMatchObject({
            status: 422,
        });
        expect(session.getSnapshot().pinStatus).toBe("locked");
        fetcher.mockResolvedValueOnce(problem(429, "rate-limit-exceeded"));
        await expect(session.verifyPin("123456")).rejects.toMatchObject({
            status: 429,
        });
        expect(session.getSnapshot().pinStatus).toBe("locked");
    });

    it("relocks when a PIN changed on another device invalidates its grant", async () => {
        const { session, fetcher } = await fixture();
        await session.verifyPin("123456");
        fetcher.mockResolvedValueOnce(
            problem(
                423,
                "https://utangph.com/problems/pin-verification-required",
            ),
        );
        await expect(session.api.request("/workspace")).rejects.toMatchObject({
            status: 423,
        });
        expect(session.getSnapshot().pinStatus).toBe("locked");
    });

    it("preserves leading zeros and rejects malformed PINs and mismatches", () => {
        expect(pinError("012345", "012345")).toBeNull();
        for (const pin of [
            "12345",
            "1234567",
            "abcdef",
            "１２３４５６",
            " 12345",
        ])
            expect(pinError(pin)).toBeTruthy();
        expect(pinError("012345", "012346")).toContain("do not match");
    });
});
