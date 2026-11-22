// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import type { Session } from "@untangph/auth";
import { AuthProvider, useAuth } from "@untangph/auth/react";
import { BrowserRouter } from "react-router";
import { App } from "../src/App";
import { createWebSession } from "../src/session";
import { createEmptyState } from "../src/finance";
import { encodeWorkspace } from "../src/workspace";

const baseUrl = "https://api.example.test/v1";
const key = `utangph.session.v1:${baseUrl}`;
const user = {
    id: "01JTESTUSER",
    name: "Jane Doe",
    email: "jane@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const saved = { token: "test-token", expiresAt: "2099-01-01T00:00:00Z" };
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
const loginResponse = () =>
    json({
        data: user,
        meta: { token: saved.token, expires_at: saved.expiresAt },
    });
const workspaceResponse = () =>
    json({
        data: {
            revision: 1,
            state: encodeWorkspace(
                createEmptyState({ ...user, displayName: "Jane" }),
            ),
        },
    });
const login = async (session: Session) => {
    await session.login({
        email: user.email,
        password: "secret-password",
        device_name: "web-browser",
    });
    await unlockFixture(session);
};
async function unlockScreen() {
    fireEvent.change(await screen.findByLabelText("Your 6-digit PIN"), {
        target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
}
function mount(session: Session) {
    return render(
        <StrictMode>
            <AuthProvider session={session}>
                <BrowserRouter>
                    <App />
                </BrowserRouter>
            </AuthProvider>
        </StrictMode>,
    );
}

beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState({}, "", "/login");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("web session persistence", () => {
    it("restores the signed-in workspace after closing the tab and waits for API validation", async () => {
        const first = createWebSession(
            baseUrl,
            pinTransport(async (url) =>
                String(url).endsWith("/auth/login")
                    ? loginResponse()
                    : workspaceResponse(),
            ),
        );
        mount(first);
        fireEvent.change(await screen.findByLabelText("Email address"), {
            target: { value: user.email },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "secret-password" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        await unlockScreen();
        await screen.findByRole("heading", { name: /Jane/ });
        expect(window.location.pathname).toBe("/dashboard");
        expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved);
        expect(sessionStorage.length).toBe(0);
        cleanup();
        sessionStorage.clear();

        let validate!: (response: Response) => void;
        const transport = vi.fn<typeof fetch>(async (url) =>
            String(url).endsWith("/auth/me")
                ? new Promise<Response>((resolve) => {
                      validate = resolve;
                  })
                : workspaceResponse(),
        );
        // A previously bookmarked login URL must also restore the existing session.
        window.history.replaceState({}, "", "/login");
        mount(createWebSession(baseUrl, pinTransport(transport)));
        expect(screen.getByText("Restoring your session…")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
        expect(screen.queryByRole("heading", { name: /Joaquin/ })).toBeNull();
        await waitFor(() => expect(transport).toHaveBeenCalledTimes(1));
        expect(
            new Headers(transport.mock.calls[0][1]?.headers).get(
                "Authorization",
            ),
        ).toBe("Bearer test-token");
        await act(async () => validate(json({ data: user })));
        expect(transport).toHaveBeenCalledTimes(1);
        await unlockScreen();
        await screen.findByRole("heading", { name: /Jane/ });
        expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
        const requested = transport.mock.calls.map(([url]) => String(url));
        expect(
            requested.filter((url) => url.endsWith("/auth/me")),
        ).toHaveLength(1);
        expect(new Set(requested)).toEqual(
            new Set([`${baseUrl}/auth/me`, `${baseUrl}/workspace`]),
        );
    });

    it("does not restore a session after signing out in the UI", async () => {
        const transport = vi.fn<typeof fetch>(async (url) => {
            if (String(url).endsWith("/auth/login")) return loginResponse();
            if (String(url).endsWith("/auth/logout"))
                return new Response(null, { status: 204 });
            return workspaceResponse();
        });
        const first = createWebSession(baseUrl, pinTransport(transport));
        await first.restore();
        await login(first);
        mount(first);
        await screen.findByRole("heading", { name: /Jane/ });
        fireEvent.click(
            screen.getByRole("button", { name: "Open profile menu" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
        await screen.findByRole("button", { name: "Sign in" });
        expect(sessionStorage.getItem(key)).toBeNull();
        expect(localStorage.getItem(key)).toBeNull();
        cleanup();
        const afterReload = vi.fn<typeof fetch>();
        const restored = createWebSession(baseUrl, afterReload);
        await restored.restore();
        expect(restored.getSnapshot().status).toBe("anonymous");
        expect(afterReload).not.toHaveBeenCalled();
    });

    it.each(["expired", "corrupt", "revoked"])(
        "clears %s stored credentials instead of restoring the account",
        async (reason) => {
            localStorage.setItem(
                key,
                reason === "corrupt"
                    ? "invalid-json"
                    : JSON.stringify({
                          ...saved,
                          expiresAt:
                              reason === "expired"
                                  ? "2000-01-01T00:00:00Z"
                                  : saved.expiresAt,
                      }),
            );
            const transport = vi.fn<typeof fetch>(async () =>
                json(
                    {
                        type: "unauthorized",
                        title: "Unauthorized",
                        status: 401,
                    },
                    401,
                ),
            );
            const session = createWebSession(baseUrl, pinTransport(transport));
            await session.restore();
            expect(session.getSnapshot().status).toBe("anonymous");
            expect(sessionStorage.getItem(key)).toBeNull();
            expect(localStorage.getItem(key)).toBeNull();
            expect(transport).toHaveBeenCalledTimes(
                reason === "revoked" ? 1 : 0,
            );
        },
    );

    it("retains the saved session through a temporary network error", async () => {
        localStorage.setItem(key, JSON.stringify(saved));
        const unavailable = createWebSession(baseUrl, async () => {
            throw new TypeError("Offline");
        });
        await unavailable.restore();
        expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved);
        const afterReload = createWebSession(baseUrl, async () =>
            json({ data: user }),
        );
        await afterReload.restore();
        expect(afterReload.getSnapshot().user).toEqual(user);
    });

    it("does not send a saved credential to a different API", async () => {
        localStorage.setItem(key, JSON.stringify(saved));
        const transport = vi.fn<typeof fetch>();
        const other = createWebSession(
            "https://other.example.test/v1",
            transport,
        );
        await other.restore();
        expect(other.getSnapshot().status).toBe("anonymous");
        expect(transport).not.toHaveBeenCalled();
        expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved);
    });

    it("allows an emailed password reset while a saved session exists and clears it after success", async () => {
        localStorage.setItem(key, JSON.stringify(saved));
        window.history.replaceState(
            {},
            "",
            "/reset-password?token=reset-test-token&email=jane%40example.test",
        );
        const transport = vi.fn<typeof fetch>(async (url) =>
            String(url).endsWith("/auth/me")
                ? json({ data: user })
                : json({ message: "Password reset." }),
        );
        const session = createWebSession(baseUrl, pinTransport(transport));
        mount(session);
        fireEvent.change(await screen.findByLabelText("New password"), {
            target: { value: "new-password" },
        });
        fireEvent.change(screen.getByLabelText("Confirm new password"), {
            target: { value: "new-password" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
        await screen.findByRole("button", { name: "Sign in" });
        expect(session.getSnapshot().status).toBe("anonymous");
        expect(sessionStorage.getItem(key)).toBeNull();
        expect(localStorage.getItem(key)).toBeNull();
        expect(window.location.search).toBe("");
    });

    it("moves an existing tab session into persistent storage without extending its expiry", async () => {
        sessionStorage.setItem(key, JSON.stringify(saved));
        const session = createWebSession(baseUrl, async () =>
            json({ data: user }),
        );

        await session.restore();

        expect(session.getSnapshot().status).toBe("authenticated");
        expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved);
        expect(sessionStorage.getItem(key)).toBeNull();
    });

    it("keeps a thirty-day session active through timer limits and clears it at expiry", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-11-22T00:00:00Z"));
        const expiresAt = "2026-12-22T00:00:00Z";
        localStorage.setItem(key, JSON.stringify({ ...saved, expiresAt }));
        const session = createWebSession(baseUrl, async () =>
            json({ data: user }),
        );
        await session.restore();
        function Status() {
            return <span>{useAuth().status}</span>;
        }
        render(
            <AuthProvider session={session}>
                <Status />
            </AuthProvider>,
        );

        await act(async () => vi.advanceTimersByTimeAsync(29 * 86_400_000));
        expect(screen.getByText("authenticated")).toBeTruthy();
        expect(localStorage.getItem(key)).not.toBeNull();

        await act(async () => vi.advanceTimersByTimeAsync(86_400_000));
        expect(screen.getByText("anonymous")).toBeTruthy();
        expect(localStorage.getItem(key)).toBeNull();
    });
});
