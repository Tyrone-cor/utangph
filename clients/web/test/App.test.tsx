// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { BrowserRouter } from "react-router";
import { AccountAccess as App } from "../src/AccountAccess";

const user = {
    id: "01JTESTUSER",
    name: "Jane Doe",
    email: "jane@example.test",
    email_verified_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: null,
};
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });

async function start(transport: typeof fetch) {
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        transport,
    );
    render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
    await screen.findByRole("button", { name: "Sign in" });
    return session;
}

beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    window.history.replaceState({}, "", "/");
    vi.restoreAllMocks();
});

describe("web authentication", () => {
    it("signs in, shows the API profile, and signs out", async () => {
        const transport = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                json({
                    data: user,
                    meta: { token: "test-token", expires_at: null },
                }),
            )
            .mockResolvedValueOnce(new Response(null, { status: 204 }));
        const session = await start(transport);
        fireEvent.change(screen.getByLabelText("Email address"), {
            target: { value: user.email },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "secret-password" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        await screen.findByRole("heading", { name: "Welcome, Jane." });
        expect(screen.getByText(user.email)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
        await screen.findByRole("button", { name: "Sign in" });
        expect(session.getSnapshot().status).toBe("anonymous");
    });

    it("shows backend validation feedback without signing in", async () => {
        await start(async () =>
            json(
                {
                    type: "validation-failed",
                    title: "Validation failed",
                    status: 422,
                    errors: {
                        email: ["These credentials do not match our records."],
                    },
                },
                422,
            ),
        );
        fireEvent.change(screen.getByLabelText("Email address"), {
            target: { value: user.email },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "bad-password" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        expect((await screen.findByRole("alert")).textContent).toContain(
            "These credentials do not match",
        );
    });

    it("retains an idempotency key when a registration is retried after a lost connection", async () => {
        const transport = vi
            .fn<typeof fetch>()
            .mockRejectedValueOnce(new TypeError("Offline"))
            .mockResolvedValueOnce(
                json({
                    data: user,
                    meta: { token: "test-token", expires_at: null },
                }),
            );
        await start(transport);
        fireEvent.click(
            screen.getByRole("button", { name: "Create an account" }),
        );
        fireEvent.change(screen.getByLabelText("Your name"), {
            target: { value: user.name },
        });
        fireEvent.change(screen.getByLabelText("Email address"), {
            target: { value: user.email.toUpperCase() },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "secret-password" },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "Continue to PIN setup" }),
        );
        fireEvent.change(screen.getByLabelText("Create your 6-digit PIN"), {
            target: { value: "012345" },
        });
        fireEvent.change(screen.getByLabelText("Confirm your PIN"), {
            target: { value: "012345" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create account" }));
        await screen.findByRole("alert");
        fireEvent.click(screen.getByRole("button", { name: "Create account" }));
        await screen.findByRole("heading", { name: "Welcome, Jane." });
        const keys = transport.mock.calls.map(([, options]) =>
            new Headers(options?.headers).get("Idempotency-Key"),
        );
        expect(keys[0]).toBeTruthy();
        expect(keys[1]).toBe(keys[0]);
        expect(JSON.parse(String(transport.mock.calls[0][1]?.body)).email).toBe(
            user.email,
        );
    });

    it("sends password recovery without a session", async () => {
        const transport = vi.fn<typeof fetch>(async () =>
            json({ message: "Check your inbox for a reset link." }),
        );
        await start(transport);
        fireEvent.click(
            screen.getByRole("button", { name: "Forgot password?" }),
        );
        fireEvent.change(screen.getByLabelText("Email address"), {
            target: { value: user.email },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "Send reset link" }),
        );
        await screen.findByText("Check your inbox for a reset link.");
        expect(transport.mock.calls[0][0]).toBe(
            "https://api.example.test/v1/auth/password/forgot",
        );
        expect(
            new Headers(transport.mock.calls[0][1]?.headers).has(
                "Authorization",
            ),
        ).toBe(false);
    });

    it("submits an emailed reset token and removes it from the URL after success", async () => {
        window.history.replaceState(
            {},
            "",
            "/reset-password?token=reset-test-token&email=jane%40example.test",
        );
        const transport = vi.fn<typeof fetch>(async () =>
            json({ message: "Password reset." }),
        );
        const session = new Session(
            createMemoryStorage(),
            "https://api.example.test/v1",
            transport,
        );
        render(
            <AuthProvider session={session}>
                <BrowserRouter>
                    <App />
                </BrowserRouter>
            </AuthProvider>,
        );
        const submit = await screen.findByRole("button", {
            name: "Reset password",
        });
        fireEvent.change(screen.getByLabelText("New password"), {
            target: { value: "new-password" },
        });
        fireEvent.change(screen.getByLabelText("Confirm new password"), {
            target: { value: "new-password" },
        });
        fireEvent.click(submit);
        await waitFor(() => expect(window.location.pathname).toBe("/login"));
        expect(window.location.search).toBe("");
        expect(
            JSON.parse(String(transport.mock.calls[0][1]?.body)),
        ).toMatchObject({
            token: "reset-test-token",
            email: user.email,
            password_confirmation: "new-password",
        });
        await screen.findByText(
            "Your password has been reset. Sign in with your new password.",
        );
    });
});
