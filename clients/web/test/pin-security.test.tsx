// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { BrowserRouter } from "react-router";
import { App } from "../src/App";
import { ChangePinSettings } from "../src/PinSecurity";

const user = {
    id: "pin-user",
    name: "Ana",
    email: "ana@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const grant = {
    data: { has_pin: true },
    meta: { unlock_token: "unlock", expires_at: "2099-01-01T00:00:00Z" },
};
const json = (data: unknown) => Response.json(data);
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

async function mount(hasPin = true, settings = false) {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const storage = createMemoryStorage();
    await storage.write({ token: "bearer", expiresAt: null });
    const fetcher = vi.fn<typeof fetch>(async (url) => {
        if (String(url).endsWith("/auth/me"))
            return json({ data: { ...user, has_pin: hasPin } });
        return json(grant);
    });
    const session = new Session(
        storage,
        "https://api.example.test/v1",
        fetcher,
    );
    await session.restore();
    if (settings) await session.verifyPin("123456");
    window.history.replaceState({}, "", "/groups/private-group");
    render(
        <AuthProvider session={session}>
            <BrowserRouter>
                {settings ? <ChangePinSettings /> : <App />}
            </BrowserRouter>
        </AuthProvider>,
    );
    return { session, fetcher };
}

it("blocks deep links and private fetches on every fresh web session", async () => {
    const { fetcher, session } = await mount();
    expect(
        screen.getByLabelText("Your 6-digit PIN").getAttribute("inputmode"),
    ).toBe("numeric");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(
        screen.queryByRole("navigation", { name: "Main navigation" }),
    ).toBeNull();
    fetcher.mockResolvedValueOnce(
        Response.json(
            {
                type: "validation-failed",
                title: "Invalid",
                status: 422,
                errors: { pin: ["Incorrect PIN. Please try again."] },
            },
            { status: 422 },
        ),
    );
    fireEvent.change(screen.getByLabelText("Your 6-digit PIN"), {
        target: { value: "999999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
        "Incorrect PIN",
    );
    expect(session.getSnapshot().pinStatus).toBe("locked");
    expect(
        (screen.getByLabelText("Your 6-digit PIN") as HTMLInputElement).value,
    ).toBe("");
});

it("requires existing users to confirm their PIN before setup reaches the server", async () => {
    const { fetcher } = await mount(false);
    fireEvent.change(screen.getByLabelText("New 6-digit PIN"), {
        target: { value: "012345" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new PIN"), {
        target: { value: "012346" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create PIN" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
        "do not match",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
});

it("verifies the current PIN before showing the new PIN and confirms a successful change", async () => {
    const { fetcher } = await mount(true, true);
    fireEvent.click(screen.getByRole("button", { name: "Change PIN" }));
    expect(screen.queryByLabelText("New 6-digit PIN")).toBeNull();
    fireEvent.change(screen.getByLabelText("Current PIN"), {
        target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify current PIN" }));
    fireEvent.change(await screen.findByLabelText("New 6-digit PIN"), {
        target: { value: "012345" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new PIN"), {
        target: { value: "012345" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save new PIN" }));
    await screen.findByText("Your PIN has been changed successfully.");
    const change = fetcher.mock.calls.find(([url]) =>
        String(url).endsWith("/auth/pin"),
    );
    expect(JSON.parse(String(change?.[1]?.body))).toEqual({
        current_pin: "123456",
        pin: "012345",
        pin_confirmation: "012345",
    });
});

it("automatically relocks after the server unlock expiry", async () => {
    const { session, fetcher } = await mount();
    fetcher.mockResolvedValueOnce(
        json({
            ...grant,
            meta: {
                ...grant.meta,
                expires_at: new Date(Date.now() + 50).toISOString(),
            },
        }),
    );
    await act(async () => {
        await session.verifyPin("123456");
    });
    await waitFor(() => expect(session.getSnapshot().pinStatus).toBe("locked"));
    expect(screen.getByLabelText("Your 6-digit PIN")).toBeTruthy();
});
