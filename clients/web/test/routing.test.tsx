// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { App } from "../src/App";
import { createDemoState } from "../src/finance";
import { createWebSession } from "../src/session";
import { encodeWorkspace } from "../src/workspace";
import { safeReturnTo } from "../src/routing";

const baseUrl = "https://api.example.test/v1";
const user = {
    id: "01JROUTINGTEST",
    name: "Jane Doe",
    email: "jane@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
const credentials = {
    token: "routing-test-token",
    expiresAt: "2099-01-01T00:00:00Z",
};
function workspace() {
    const state = createDemoState();
    state.profile = {
        ...state.profile,
        name: user.name,
        displayName: "Jane",
        email: user.email,
    };
    return json({ data: { revision: 1, state: encodeWorkspace(state) } });
}
function mount(path: string, session: Session) {
    window.history.replaceState({}, "", path);
    return render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
}
function demo(path = "/demo/dashboard") {
    const transport = vi.fn<typeof fetch>();
    mount(path, new Session(createMemoryStorage(), baseUrl, transport));
    return transport;
}
async function signIn() {
    fireEvent.change(await screen.findByLabelText("Email address"), {
        target: { value: user.email },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "secret-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await unlockScreen();
}
async function unlockScreen() {
    fireEvent.change(await screen.findByLabelText("Your 6-digit PIN"), {
        target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
}
function saveSession() {
    localStorage.setItem(
        `utangph.session.v1:${baseUrl}`,
        JSON.stringify(credentials),
    );
}
beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("SPA routing", () => {
    it("opens the landing page without creating a demo workspace, then enters the existing demo", async () => {
        const transport = demo("/");
        await screen.findByRole("heading", {
            name: "Good friends. Clear balances.",
        });
        expect(localStorage.getItem("utangph.demo.v1")).toBeNull();
        expect(
            screen
                .getByRole("img", { name: /actual UtangPH demo dashboard/ })
                .getAttribute("src"),
        ).toBe("/images/demo-dashboard.png");
        fireEvent.click(
            screen.getByRole("link", { name: "Explore the live demo" }),
        );
        await screen.findByRole("heading", { name: /Joaquin/ });
        expect(window.location.pathname).toBe("/demo/dashboard");
        expect(transport).not.toHaveBeenCalled();
    });

    it("lets visitors explore the split example and then create an account", async () => {
        const transport = demo("/");
        await screen.findByRole("heading", {
            name: "Good friends. Clear balances.",
        });
        fireEvent.click(screen.getByRole("button", { name: "2 people" }));
        expect(screen.getByText("₱640.00")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "3 people" }));
        expect(
            screen.getByText("2 × ₱426.67 + 1 × ₱426.66 = ₱1,280"),
        ).toBeTruthy();
        fireEvent.click(
            within(
                screen.getByRole("region", {
                    name: "Good friends. Clear balances.",
                }),
            ).getByRole("link", { name: "Create your account" }),
        );
        await screen.findByLabelText("Your name");
        expect(window.location.pathname).toBe("/register");
        expect(transport).not.toHaveBeenCalled();
    });

    it.each(["/login", "/register"])(
        "offers the same existing demo from %s",
        async (path) => {
            const transport = demo(path);
            fireEvent.click(
                await screen.findByRole("link", { name: "Try the demo" }),
            );
            await screen.findByRole("heading", { name: /Joaquin/ });
            expect(window.location.pathname).toBe("/demo/dashboard");
            expect(transport).not.toHaveBeenCalled();
        },
    );

    it("updates page URLs and active navigation through Back and Forward", async () => {
        demo();
        await screen.findByRole("heading", { name: /Joaquin/ });
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        fireEvent.click(within(nav).getByRole("link", { name: "Reports" }));
        await screen.findByRole("heading", {
            name: "Reports & insights",
        });
        expect(window.location.pathname).toBe("/demo/reports");
        expect(
            within(nav)
                .getByRole("link", { name: "Reports" })
                .getAttribute("aria-current"),
        ).toBe("page");
        fireEvent.click(
            within(nav).getByRole("link", { name: "Group Expenses" }),
        );
        expect(window.location.pathname).toBe("/demo/groups");
        await act(async () => window.history.back());
        await waitFor(() =>
            expect(window.location.pathname).toBe("/demo/reports"),
        );
        await screen.findByRole("heading", {
            name: "Reports & insights",
        });
        await act(async () => window.history.forward());
        await screen.findByRole("heading", { name: "Group expenses" });
        expect(window.location.pathname).toBe("/demo/groups");
    });

    it("opens and reloads group and bill deep links", async () => {
        const transport = demo("/demo/groups/barkada");
        await screen.findByRole("heading", { name: "Barkada Trip" });
        cleanup();
        demo("/demo/bills/bill-beach");
        const dialog = await screen.findByRole("dialog");
        expect(
            within(dialog).getByRole("heading", {
                name: "Beach trip contributions",
            }),
        ).toBeTruthy();
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Close dialog" }),
        );
        await waitFor(() =>
            expect(window.location.pathname).toBe("/demo/groups"),
        );
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(transport).not.toHaveBeenCalled();
    });

    it("preserves generated demo debt IDs when a detail URL is refreshed", async () => {
        demo("/demo/groups/barkada");
        await screen.findByRole("heading", { name: "Barkada Trip" });
        const state = JSON.parse(localStorage.getItem("utangph.demo.v1")!);
        const ana = state.debts.find(
            (debt: { person: string }) => debt.person === "Ana",
        );
        cleanup();
        demo(`/demo/utang/${ana.id}`);
        expect(
            within(await screen.findByRole("dialog")).getByRole("heading", {
                name: "Ana",
            }),
        ).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
        expect(window.location.pathname).toBe("/demo/utang");
    });

    it("opens debt details with URLs and follows Back/Forward without stale dialogs", async () => {
        demo();
        fireEvent.click(
            await screen.findByRole("button", {
                name: /Juan D.*Dinner at Jollibee/,
            }),
        );
        expect(window.location.pathname).toBe("/demo/utang/debt-juan");
        await screen.findByRole("dialog");
        await act(async () => window.history.back());
        await screen.findByRole("heading", { name: /Joaquin/ });
        expect(screen.queryByRole("dialog")).toBeNull();
        await act(async () => window.history.forward());
        expect(
            within(await screen.findByRole("dialog")).getByRole("heading", {
                name: "Juan D.",
            }),
        ).toBeTruthy();
    });

    it("returns to a protected group URL after signing in", async () => {
        const transport = vi.fn<typeof fetch>(async (url) =>
            String(url).endsWith("/auth/login")
                ? json({
                      data: user,
                      meta: {
                          token: credentials.token,
                          expires_at: credentials.expiresAt,
                      },
                  })
                : workspace(),
        );
        mount(
            "/groups/barkada?view=expenses",
            createWebSession(baseUrl, pinTransport(transport)),
        );
        await screen.findByRole("button", { name: "Sign in" });
        expect(window.location.pathname).toBe("/login");
        await signIn();
        await screen.findByRole("heading", { name: "Barkada Trip" });
        expect(window.location.pathname + window.location.search).toBe(
            "/groups/barkada?view=expenses",
        );
        expect(
            screen.queryByRole("button", { name: /Demo workspace/ }),
        ).toBeNull();
    });

    it("keeps a saved session on a nested URL and waits for workspace hydration before judging the record", async () => {
        saveSession();
        let finish!: (response: Response) => void;
        const transport = vi.fn<typeof fetch>(async (url) =>
            String(url).endsWith("/auth/me")
                ? json({ data: user })
                : new Promise<Response>((resolve) => {
                      finish = resolve;
                  }),
        );
        mount(
            "/groups/barkada",
            createWebSession(baseUrl, pinTransport(transport)),
        );
        await unlockScreen();
        await screen.findByText("Getting your workspace ready…");
        expect(window.location.pathname).toBe("/groups/barkada");
        expect(screen.queryByText("Record not found")).toBeNull();
        expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
        await act(async () => finish(workspace()));
        await screen.findByRole("heading", { name: "Barkada Trip" });
        const before = transport.mock.calls.length;
        fireEvent.click(
            within(
                screen.getByRole("navigation", { name: "Main navigation" }),
            ).getByRole("link", { name: "Reports" }),
        );
        expect(window.location.pathname).toBe("/reports");
        expect(transport.mock.calls).toHaveLength(before);
    });

    it("routes registration and recovery modes through real URLs", async () => {
        demo("/login");
        fireEvent.click(
            await screen.findByRole("button", { name: "Create an account" }),
        );
        expect(window.location.pathname).toBe("/register");
        await screen.findByLabelText("Your name");
        await act(async () => window.history.back());
        fireEvent.click(
            await screen.findByRole("button", { name: "Forgot password?" }),
        );
        expect(window.location.pathname).toBe("/forgot-password");
        await screen.findByRole("button", { name: "Send reset link" });
        cleanup();
        demo("/register");
        await screen.findByLabelText("Your name");
    });

    it.each([
        "/demo/groups/missing",
        "/demo/utang/missing",
        "/demo/bills/missing",
    ])("handles an unavailable record at %s", async (path) => {
        demo(path);
        await screen.findByRole("heading", { name: "Record not found" });
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("shows a useful 404 for an unknown page", async () => {
        demo("/unknown-page");
        await screen.findByRole("heading", { name: "Page not found" });
        expect(
            screen
                .getByRole("link", { name: "Back to dashboard" })
                .getAttribute("href"),
        ).toBe("/demo/dashboard");
    });

    it("preserves group and settings tabs in the URL", async () => {
        demo("/demo/groups/barkada?tab=members");
        await screen.findByLabelText("New member name");
        fireEvent.click(screen.getByRole("button", { name: "Contributions" }));
        expect(window.location.search).toBe("?tab=contributions");
        cleanup();
        demo("/demo/settings?tab=account");
        await screen.findByRole("button", { name: "Reset demo" });
        fireEvent.click(
            screen.getByRole("button", { name: "Payment details" }),
        );
        expect(window.location.search).toBe("?tab=payments");
    });

    it("returns an expired API session to sign-in rather than exposing demo records", async () => {
        saveSession();
        const transport = vi.fn<typeof fetch>(async (url) =>
            String(url).endsWith("/auth/me")
                ? json({ data: user })
                : json(
                      {
                          type: "unauthorized",
                          title: "Unauthorized",
                          status: 401,
                      },
                      401,
                  ),
        );
        mount("/utang", createWebSession(baseUrl, pinTransport(transport)));
        await unlockScreen();
        await screen.findByRole("button", { name: "Sign in" });
        expect(window.location.pathname).toBe("/login");
        expect(sessionStorage.length).toBe(0);
        expect(
            localStorage.getItem(`utangph.session.v1:${baseUrl}`),
        ).toBeNull();
        expect(screen.queryByRole("heading", { name: /Joaquin/ })).toBeNull();
    });

    it.each([
        "https://outside.test",
        "//outside.test",
        "/\\outside.test",
        "/login",
        "/demo/dashboard",
        "/unknown",
    ])("rejects an unsafe post-login destination %s", (path) => {
        expect(safeReturnTo(path)).toBe("/dashboard");
    });
});
