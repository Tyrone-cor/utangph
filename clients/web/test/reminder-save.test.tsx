// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { BrowserRouter } from "react-router";
import { App } from "../src/App";
import { createEmptyState, shiftDate, today } from "../src/finance";
import type { AppState } from "../src/finance";
import { decodeWorkspace, encodeWorkspace } from "../src/workspace";

const user = {
    id: "01JREMINDERTEST",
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

function workspace() {
    const state = createEmptyState({ ...user, displayName: "Jane" });
    state.reminders = [
        {
            id: "dinner-reminder",
            person: "Ana",
            title: "Dinner",
            date: today(),
            status: "scheduled",
            channel: "in-app",
        },
    ];
    return state;
}

async function start(
    state: AppState,
    save: (options: RequestInit) => Promise<Response>,
) {
    const writes = vi.fn(save);
    const transport = vi.fn<typeof fetch>(async (url, options) => {
        const path = new URL(String(url)).pathname;
        if (path === "/v1/auth/login")
            return json({ data: user, meta: { token: "test-token" } });
        if (path === "/v1/workspace") {
            if (options?.method === "PUT") return writes(options);
            return json({
                data: { revision: 1, state: encodeWorkspace(state) },
            });
        }
        throw new Error(`Unexpected request: ${path}`);
    });
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        pinTransport(transport),
    );
    await session.restore();
    await session.login({
        email: user.email,
        password: "secret-password",
        device_name: "test-browser",
    });
    await unlockFixture(session);
    window.history.replaceState({}, "", "/dashboard");
    render(
        <StrictMode>
            <AuthProvider session={session}>
                <BrowserRouter>
                    <App />
                </BrowserRouter>
            </AuthProvider>
        </StrictMode>,
    );
    await screen.findByRole("heading", { name: /Jane/ });
    return writes;
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-11-19T12:00:00+08:00"));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.history.replaceState({}, "", "/");
});

it.each([429, 409, 422, "offline"] as const)(
    "does not repeat automatic reminder saves after %s failures or UI renders",
    async (failure) => {
        let attempts = 0;
        const writes = await start(workspace(), async () => {
            // Hold an unexpected retry so the regression fails without an endless loop.
            if (++attempts > 1) return new Promise<Response>(() => {});
            if (failure === "offline") throw new TypeError("Offline");
            return json(
                {
                    type: "https://apiguide.dev/errors/conflict",
                    title: "Save failed",
                    status: failure,
                    detail: "The reminder could not be saved.",
                },
                failure,
            );
        });
        const message =
            failure === 429
                ? "Too many attempts. Please wait a moment before trying again."
                : failure === "offline"
                  ? "We could not connect. Check your connection and try again."
                  : "The reminder could not be saved.";
        expect(await screen.findByText(message)).toBeTruthy();
        expect(writes).toHaveBeenCalledTimes(1);

        fireEvent.click(
            screen.getByRole("button", { name: "Open profile menu" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Dismiss error" }));
        await act(async () => {});
        expect(writes).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("alert")).toBeNull();

        // Advancing the same-day clock must not quietly restart the failed save.
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60000);
        });
        expect(writes).toHaveBeenCalledTimes(1);
    },
);

it("saves one daily prompt and still allows an explicit workspace edit", async () => {
    const writes = await start(workspace(), async (options) => {
        const input = JSON.parse(String(options.body));
        return json({
            data: { revision: input.revision + 1, state: input.state },
        });
    });
    expect(writes).toHaveBeenCalledTimes(1);
    const input = JSON.parse(String(writes.mock.calls[0][0].body));
    expect(input.revision).toBe(1);
    expect(decodeWorkspace(input.state).notifications).toEqual([
        expect.objectContaining({
            id: `reminders-due-${today()}`,
            type: "reminder",
            read: false,
        }),
    ]);

    fireEvent.click(
        await screen.findByRole("button", { name: "Notifications, 1 unread" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
    await screen.findByText("All notifications marked as read");
    expect(writes).toHaveBeenCalledTimes(2);
    const edit = JSON.parse(String(writes.mock.calls[1][0].body));
    expect(edit.revision).toBe(2);
    expect(decodeWorkspace(edit.state).notifications[0].read).toBe(true);
});

it("can save the next day's reminder prompt after a failed attempt", async () => {
    vi.setSystemTime(new Date("2026-11-19T23:59:30+08:00"));
    let attempts = 0;
    const writes = await start(workspace(), async (options) => {
        if (++attempts === 1)
            return json(
                {
                    type: "https://apiguide.dev/errors/conflict",
                    title: "Conflict",
                    status: 409,
                    detail: "Reload before saving again.",
                },
                409,
            );
        const input = JSON.parse(String(options.body));
        return json({
            data: { revision: input.revision + 1, state: input.state },
        });
    });
    await screen.findByText("Reload before saving again.");
    expect(writes).toHaveBeenCalledTimes(1);
    await act(async () => {
        await vi.advanceTimersByTimeAsync(60000);
    });
    expect(writes).toHaveBeenCalledTimes(2);
    const input = JSON.parse(String(writes.mock.calls[1][0].body));
    expect(decodeWorkspace(input.state).notifications[0].id).toBe(
        "reminders-due-2026-11-20",
    );
});

it.each(["future", "disabled", "already saved"])(
    "does not save a daily prompt when reminders are %s",
    async (reason) => {
        const state = workspace();
        if (reason === "future")
            state.reminders[0].date = shiftDate(today(), 1);
        if (reason === "disabled") state.profile.preferences!.reminders = false;
        if (reason === "already saved")
            state.notifications = [
                {
                    id: `reminders-due-${today()}`,
                    title: "Your friendly reminders are ready",
                    message: "Ana · Dinner",
                    date: new Date().toISOString(),
                    read: false,
                    type: "reminder",
                },
            ];
        const writes = await start(state, async () => json({}));
        fireEvent.click(
            screen.getByRole("button", { name: "Open profile menu" }),
        );
        await act(async () => {});
        expect(writes).not.toHaveBeenCalled();
    },
);
