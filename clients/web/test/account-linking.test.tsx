import type { ServerReminder } from "../../shared/reminders";
// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "@untangph/auth/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { createApiClient } from "@untangph/api-client";
import {
    AccountPicker,
    PublicAccountSettings,
    LinkedDebtDetail,
    allPages,
    privateChanges,
    projectSharing,
} from "../src/AccountLinking";
import type {
    Account,
    AccountNotice,
    SharedDebt,
    Sharing,
} from "../src/AccountLinking";
import { App } from "../src/App";
import {
    createEmptyState,
    debtOutstanding,
    debtStatus,
    getSummary,
    today,
    shiftDate,
} from "../src/finance";
import { decodeWorkspace, encodeWorkspace } from "../src/workspace";
import type { Reminder } from "../src/finance";
import { safeReturnTo } from "../src/routing";

const baseUrl = "https://api.example.test/v1";
const actor = {
    id: "01KAXQ6PH4B7MYFWKXJPT6KEK4",
    name: "Ana Sender",
    username: "ana_sender",
    email: "ana@example.test",
    has_pin: true,
    email_verified_at: "2026-11-01T00:00:00Z",
    created_at: null,
    updated_at: null,
};
const other: Account = {
    id: "01KAXQ6PH4B7MYFWKXJPT6KEK5",
    display_name: "Juan Cruz",
    avatar: null,
    email_verified: true,
};
const identity: Account = {
    id: actor.id,
    display_name: actor.name,
    avatar: null,
};
function record(overrides: Partial<SharedDebt> = {}): SharedDebt {
    return {
        id: "01KAXQ6PH4B7MYFWKXJPT6KEK6",
        creator_id: actor.id,
        creditor: identity,
        debtor: other,
        description: "Shared dinner",
        amount: 50000,
        outstanding: 0,
        status: "pending",
        date: "2026-11-15",
        due_date: null,
        acknowledged_at: null,
        source_record_id: null,
        source_linked_at: null,
        payments: [],
        created_at: "2026-11-15T00:00:00Z",
        updated_at: "2026-11-15T00:00:00Z",
        ...overrides,
    };
}
const json = (
    body: unknown,
    status = 200,
    headers: Record<string, string> = {},
) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ...headers },
    });
beforeEach(() => {
    window.history.replaceState({}, "", "/utang");
    sessionStorage.clear();
    localStorage.clear();
    vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});
async function mount(fetcher: typeof fetch, path = "/utang") {
    const session = new Session(
        createMemoryStorage(),
        baseUrl,
        pinTransport(fetcher),
    );
    await session.restore();
    await session.login({
        email: actor.email,
        password: "secret-password",
        device_name: "test",
    });
    await unlockFixture(session);
    window.history.replaceState({}, "", path);
    render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
    return session;
}

describe("shared ledger projections", () => {
    it("keeps proposals out of both balances while showing their pending status", () => {
        const state = projectSharing(
            createEmptyState(),
            [record()],
            [],
            actor.id,
        );
        expect(getSummary(state).receivable).toBe(0);
        expect(debtStatus(state.debts[0])).toBe("pending");
        expect(debtOutstanding(state.debts[0])).toBe(0);
    });
    it("transfers only remaining source balance and preserves private history on later saves", () => {
        const stored = createEmptyState();
        stored.debts = [
            {
                id: "legacy",
                person: "Manual Juan",
                description: "Dinner",
                direction: "lent",
                amount: 60000,
                date: "2026-11-01",
                status: "private",
                notes: "private note",
                payments: [
                    {
                        id: "old",
                        amount: 10000,
                        method: "Cash",
                        date: "2026-11-03",
                        status: "confirmed",
                    },
                ],
            },
        ];
        const shared = record({
            status: "acknowledged",
            outstanding: 50000,
            source_record_id: "legacy",
            source_linked_at: "2026-11-15T00:00:00Z",
        });
        const projected = projectSharing(stored, [shared], [], actor.id);
        expect(projected.debts).toHaveLength(1);
        expect(getSummary(projected).receivable).toBe(50000);
        const saved = privateChanges(
            {
                ...projected,
                profile: { ...projected.profile, displayName: "New name" },
            },
            stored,
            [shared],
        );
        expect(saved.debts).toEqual(stored.debts);
        expect(saved.profile.displayName).toBe("New name");
        expect(saved.debts[0].notes).toBe("private note");
    });
    it("retains the manual balance until consent and removes account notices from private saves", () => {
        const stored = createEmptyState();
        stored.debts = [
            {
                id: "legacy",
                person: "Juan",
                description: "Dinner",
                amount: 50000,
                direction: "lent",
                date: "2026-11-01",
                status: "private",
                payments: [],
            },
        ];
        const shared = record({ source_record_id: "legacy" });
        const notice: AccountNotice = {
            id: "notice",
            debt_id: shared.id,
            sender_id: other.id,
            kind: "proposed",
            title: "Proposal",
            message: "Review",
            sender_name: "Juan",
            outstanding: 50000,
            description: "Dinner",
            url: "/utang/linked-" + shared.id,
            read_at: null,
            created_at: "2026-11-15T00:00:00Z",
        };
        const state = projectSharing(stored, [shared], [notice], actor.id);
        expect(getSummary(state).receivable).toBe(50000);
        expect(privateChanges(state, stored, [shared]).notifications).toEqual(
            [],
        );
    });
    it("does not resurrect a cancelled transferred private debt", () => {
        const stored = createEmptyState();
        stored.debts = [
            {
                id: "legacy",
                person: "Juan",
                description: "Dinner",
                amount: 50000,
                direction: "lent",
                date: "2026-11-01",
                status: "private",
                payments: [],
            },
        ];
        const state = projectSharing(
            stored,
            [
                record({
                    status: "cancelled",
                    source_record_id: "legacy",
                    source_linked_at: "2026-11-15",
                }),
            ],
            [],
            actor.id,
        );
        expect(getSummary(state).receivable).toBe(0);
        expect(state.debts).toHaveLength(1);
    });
});

it("follows only cursor values from server pagination links", async () => {
    const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
            json([other], 200, {
                Link: '<https://evil.example/notifications?cursor=next-cursor>; rel="next"',
            }),
        )
        .mockResolvedValueOnce(json([identity]));
    const api = createApiClient({ baseUrl, fetch: fetcher });
    expect(await allPages<Account>(api, "/users/search")).toEqual([
        other,
        identity,
    ]);
    expect(String(fetcher.mock.calls[1][0])).toBe(
        baseUrl + "/users/search?per_page=100&cursor=next-cursor",
    );
});

it("requires a real account selection and displays its public name without a username", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([other]));
    const api = createApiClient({ baseUrl, fetch: fetcher });
    const selected = vi.fn();
    render(<AccountPicker api={api} selected={null} onSelect={selected} />);
    fireEvent.change(
        screen.getByPlaceholderText("Display name or exact email"),
        {
            target: { value: "juan" },
        },
    );
    fireEvent.click(
        await screen.findByRole("button", {
            name: /Juan Cruz.*Select/,
        }),
    );
    expect(selected).toHaveBeenCalledWith(other);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/@juan_cruz/)).toBeNull();
});

it("shows unverified accounts by name with an explanation and prevents their selection", async () => {
    const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(json([{ ...other, email_verified: false }]));
    const api = createApiClient({ baseUrl, fetch: fetcher });
    const selected = vi.fn();
    render(<AccountPicker api={api} selected={null} onSelect={selected} />);
    fireEvent.change(screen.getByLabelText("Find a registered account"), {
        target: { value: "Juan Cruz" },
    });
    expect(screen.queryByText(/No matching account/)).toBeNull();
    const result = await screen.findByRole("button", {
        name: /Juan Cruz.*Email verification needed/,
    });
    expect((result as HTMLButtonElement).disabled).toBe(true);
    selected.mockClear();
    fireEvent.click(result);
    expect(selected).not.toHaveBeenCalled();
    expect(
        new URL(String(fetcher.mock.calls[0][0])).searchParams.get("q"),
    ).toBe("Juan Cruz");
});

it("shows no matches only after a successful search and skips short handles", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([]));
    const api = createApiClient({ baseUrl, fetch: fetcher });
    render(<AccountPicker api={api} selected={null} onSelect={() => {}} />);
    const input = screen.getByLabelText("Find a registered account");
    fireEvent.change(input, { target: { value: "@ju" } });
    expect(screen.queryByText(/No matching account/)).toBeNull();
    fireEvent.change(input, { target: { value: "missing" } });
    expect(screen.queryByText(/No matching account/)).toBeNull();
    expect(await screen.findByText(/No matching account/)).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(1);
});

it("reports failed searches without claiming no matching accounts exist", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
        json(
            {
                type: "https://apiguide.dev/errors/forbidden",
                title: "Forbidden",
                status: 403,
                detail: "Sign in again to renew search access.",
            },
            403,
        ),
    );
    const api = createApiClient({ baseUrl, fetch: fetcher });
    render(<AccountPicker api={api} selected={null} onSelect={() => {}} />);
    fireEvent.change(screen.getByLabelText("Find a registered account"), {
        target: { value: "juan" },
    });
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText(/No matching account/)).toBeNull();
});

it("ignores an old search response after the query changes", async () => {
    let resolveFirst!: (response: Response) => void;
    const fetcher = vi
        .fn<typeof fetch>()
        .mockImplementationOnce(
            () =>
                new Promise<Response>((resolve) => {
                    resolveFirst = resolve;
                }),
        )
        .mockResolvedValue(
            json([
                {
                    ...other,
                    id: "new-account",
                    display_name: "Maria Cruz",
                },
            ]),
        );
    const api = createApiClient({ baseUrl, fetch: fetcher });
    render(<AccountPicker api={api} selected={null} onSelect={() => {}} />);
    const input = screen.getByLabelText("Find a registered account");
    fireEvent.change(input, { target: { value: "juan" } });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: "maria" } });
    expect(
        await screen.findByRole("button", { name: /Maria Cruz.*Select/ }),
    ).toBeTruthy();
    await act(async () => resolveFirst(json([other])));
    expect(
        screen.queryByRole("button", { name: /Juan Cruz.*Select/ }),
    ).toBeNull();
    expect(
        screen.getByRole("button", { name: /Maria Cruz.*Select/ }),
    ).toBeTruthy();
});

it("lets an unverified account request verification and refresh its status in settings", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/auth/login"))
            return json({
                data: { ...actor, email_verified_at: null },
                meta: { token: "token", expires_at: null },
            });
        if (path.endsWith("/auth/email/verification-notification"))
            return json({}, 202);
        if (path.endsWith("/auth/me")) return json({ data: actor });
        throw new Error("Unexpected request " + path);
    });
    const session = new Session(
        createMemoryStorage(),
        baseUrl,
        pinTransport(fetcher),
    );
    await session.restore();
    await session.login({
        email: actor.email,
        password: "secret-password",
        device_name: "test",
    });
    await unlockFixture(session);
    render(
        <AuthProvider session={session}>
            <PublicAccountSettings />
        </AuthProvider>,
    );
    fireEvent.click(
        screen.getByRole("button", { name: "Resend verification email" }),
    );
    expect(
        await screen.findByText(/Verification email requested/),
    ).toBeTruthy();
    fireEvent.click(
        screen.getByRole("button", { name: "Refresh verification status" }),
    );
    await waitFor(() =>
        expect(
            screen.queryByRole("button", { name: "Resend verification email" }),
        ).toBeNull(),
    );
    expect(session.getSnapshot().user?.email_verified_at).toBe(
        actor.email_verified_at,
    );
});

it("creates a proposal using the selected account ID only after identity confirmation", async () => {
    const requests: { path: string; body: Record<string, unknown> }[] = [];
    let records: SharedDebt[] = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
        const url = new URL(String(input)),
            path = url.pathname;
        if (path === "/v1/auth/login")
            return json({
                data: actor,
                meta: { token: "token", expires_at: null },
            });
        if (path === "/v1/workspace")
            return json({
                data: {
                    revision: 1,
                    state: encodeWorkspace(
                        createEmptyState({
                            name: actor.name,
                            displayName: "Ana",
                            email: actor.email,
                        }),
                    ),
                    sharing_available: true,
                },
            });
        if (path === "/v1/reminders") return json([]);
        if (path === "/v1/notifications") return json([]);
        if (path === "/v1/users/search") return json([other]);
        if (path === "/v1/debts" && init?.method === "POST") {
            const body = JSON.parse(String(init.body));
            requests.push({ path, body });
            records = [record()];
            return json({ data: records[0] }, 201);
        }
        if (path === "/v1/debts") return json(records);
        throw new Error("Unexpected request " + path);
    });
    await mount(fetcher);
    fireEvent.click(await screen.findByRole("button", { name: /Add utang/ }));
    const dialog = screen.getByRole("dialog");
    expect(
        (
            within(dialog).getByRole("button", {
                name: "Send debt proposal",
            }) as HTMLButtonElement
        ).disabled,
    ).toBe(true);
    fireEvent.change(
        within(dialog).getByPlaceholderText("Display name or exact email"),
        { target: { value: "juan" } },
    );
    fireEvent.click(
        await within(dialog).findByRole("button", {
            name: /Juan Cruz.*Select/,
        }),
    );
    fireEvent.change(within(dialog).getByLabelText("Amount (₱)"), {
        target: { value: "500.00" },
    });
    fireEvent.change(within(dialog).getByLabelText("What was it for?"), {
        target: { value: "Dinner" },
    });
    fireEvent.click(within(dialog).getByRole("checkbox"));
    fireEvent.click(
        within(dialog).getByRole("button", { name: "Send debt proposal" }),
    );
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body.counterparty_id).toBe(other.id);
    expect(requests[0].body.amount).toBe(50000);
    expect(requests[0].body.client_id).toMatch(/^[a-f0-9-]{36}$/);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("keeps manual fallback explicit and disables recipient notification claims", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/auth/login"))
            return json({
                data: actor,
                meta: { token: "token", expires_at: null },
            });
        if (path.endsWith("/workspace"))
            return json({
                data: {
                    revision: 1,
                    state: encodeWorkspace(
                        createEmptyState({
                            name: actor.name,
                            displayName: "Ana",
                            email: actor.email,
                        }),
                    ),
                    sharing_available: true,
                },
            });
        return json([]);
    });
    await mount(fetcher);
    fireEvent.click(await screen.findByRole("button", { name: /Add utang/ }));
    fireEvent.click(screen.getByRole("button", { name: /Use a manual/ }));
    expect(
        screen.getByText(/Recipient notifications are disabled until/),
    ).toBeTruthy();
    expect(screen.getByPlaceholderText("e.g. Juan Dela Cruz")).toBeTruthy();
});

it("keeps secure invitation URLs through sign-in and rejects arbitrary return URLs", () => {
    const path = "/invitations/" + "a".repeat(64);
    expect(safeReturnTo(path)).toBe(path);
    expect(safeReturnTo("//evil.test")).toBe("/dashboard");
    expect(safeReturnTo("/invitations/not-a-token")).toBe("/dashboard");
});

it("gives separate intentional payments new IDs after a successful save", async () => {
    const debt = record({ status: "acknowledged", outstanding: 50000 });
    const mutate = vi.fn<Sharing["mutate"]>().mockResolvedValue(debt);
    const sharing: Sharing = {
        debts: [debt],
        notices: [],
        reminders: [],
        error: "",
        loading: false,
        refresh: async () => {},
        read: async () => {},
        mutate,
        api: createApiClient({ baseUrl }),
        userId: other.id,
    };
    render(<LinkedDebtDetail debt={debt} sharing={sharing} />);
    const input = screen.getByLabelText("Payment amount (₱)");
    fireEvent.change(input, { target: { value: "100.00" } });
    fireEvent.click(
        screen.getByRole("button", { name: "Submit for creditor review" }),
    );
    await screen.findByText("Shared ledger updated.");
    await waitFor(() =>
        expect(
            (
                screen.getByRole("button", {
                    name: "Submit for creditor review",
                }) as HTMLButtonElement
            ).disabled,
        ).toBe(false),
    );
    fireEvent.change(input, { target: { value: "100.00" } });
    fireEvent.click(
        screen.getByRole("button", { name: "Submit for creditor review" }),
    );
    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(2));
    expect(mutate.mock.calls[0][2]).not.toBe(mutate.mock.calls[1][2]);
});

it("clears a pending confirmation when another debt is opened", async () => {
    const debt = record();
    const sharing: Sharing = {
        debts: [debt],
        notices: [],
        reminders: [],
        error: "",
        loading: false,
        refresh: async () => {},
        read: async () => {},
        mutate: vi.fn<Sharing["mutate"]>(),
        api: createApiClient({ baseUrl }),
        userId: other.id,
    };
    const view = render(<LinkedDebtDetail debt={debt} sharing={sharing} />);
    fireEvent.click(screen.getByRole("button", { name: "Review and accept" }));
    expect(screen.getByRole("button", { name: "Confirm accept" })).toBeTruthy();
    view.rerender(
        <LinkedDebtDetail
            debt={{ ...debt, id: "01KAXQ6PH4B7MYFWKXJPT6KEK7" }}
            sharing={sharing}
        />,
    );
    expect(screen.queryByRole("button", { name: "Confirm accept" })).toBeNull();
});

function accountDraft(): Reminder {
    return {
        id: "reminder-draft",
        person: other.display_name,
        title: "Shared dinner",
        message: "Hi Juan, could you update me about dinner?",
        date: shiftDate(today(), 5),
        status: "scheduled",
        channel: "in-app",
        account: {
            recipientId: other.id,
            sharedDebtId: record().id,
            requestId: "24b9ff08-2b6b-4345-9e60-7adc5c50b5dd",
        },
    };
}
function reminderAPI(
    options: {
        debts?: SharedDebt[];
        reminders?: Reminder[];
        failSend?: boolean;
        failSave?: boolean;
        waitForDebts?: Promise<Response>;
    } = {},
) {
    let state = createEmptyState({
        name: actor.name,
        displayName: "Ana",
        email: actor.email,
    });
    state.reminders = options.reminders ?? [];
    let revision = 1,
        failSend = options.failSend ?? false,
        failSave = options.failSave ?? false;
    const sends: { body: Record<string, unknown>; key: string | null }[] = [];
    const saves: (typeof state)[] = [];
    const serverReminders: ServerReminder[] = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/auth/login"))
            return json({
                data: actor,
                meta: { token: "token", expires_at: null },
            });
        if (path.endsWith("/workspace")) {
            if (init?.method === "PUT") {
                if (failSave) {
                    failSave = false;
                    return json(
                        {
                            title: "Conflict",
                            status: 409,
                            detail: "History save failed.",
                        },
                        409,
                    );
                }
                state = decodeWorkspace(JSON.parse(String(init.body)).state);
                revision++;
                saves.push(state);
            }
            return json({
                data: {
                    revision,
                    state: encodeWorkspace(state),
                    sharing_available: true,
                },
            });
        }
        if (path.endsWith("/reminders") && init?.method !== "POST")
            return json(serverReminders);
        if (path.endsWith("/notifications")) return json([]);
        if (path.endsWith("/users/search")) return json([other]);
        if (path.endsWith("/debts") && options.waitForDebts)
            return options.waitForDebts;
        if (path.endsWith("/debts"))
            return json(
                options.debts ?? [
                    record({ status: "acknowledged", outstanding: 50000 }),
                ],
            );
        if (path.endsWith("/reminders") && init?.method === "POST") {
            const body = JSON.parse(String(init.body));
            sends.push({
                body,
                key: new Headers(init.headers).get("Idempotency-Key"),
            });
            if (failSend) {
                failSend = false;
                return json(
                    {
                        title: "Forbidden",
                        status: 403,
                        detail: "The reminder could not be sent.",
                    },
                    403,
                );
            }
            if (path === "/v1/reminders") {
                const row: ServerReminder = {
                    id: "01KAXQ6PH4B7MYFWKXJPT6KEK8",
                    sender_id: actor.id,
                    recipient_id: other.id,
                    debt_id: record().id,
                    client_id: body.client_id,
                    message: body.message,
                    status: body.delivery === "later" ? "scheduled" : "sent",
                    revision: 1,
                    timezone: body.timezone,
                    scheduled_at: body.scheduled_at ?? new Date().toISOString(),
                    available_at: body.scheduled_at ?? new Date().toISOString(),
                    sent_at:
                        body.delivery === "later"
                            ? null
                            : new Date().toISOString(),
                    notification_id:
                        body.delivery === "later" ? null : "notice-id",
                    cancel_reason: null,
                    created_at: new Date().toISOString(),
                };
                serverReminders.push(row);
                return json({ data: row }, 201);
            }
            return json({
                data: {
                    id: "01KAXQ6PH4B7MYFWKXJPT6KEK8",
                    debt_id: record().id,
                    sender_id: actor.id,
                    kind: "reminder",
                    message: body.message,
                    created_at: "2026-11-15T00:00:00Z",
                },
            });
        }
        throw new Error("Unexpected request " + path);
    });
    return { fetcher, sends, saves, serverReminders };
}
async function openAccountReminder() {
    fireEvent.click(
        await screen.findByRole("button", { name: "Schedule reminder" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Reminder recipient"), {
        target: { value: "account" },
    });
    fireEvent.change(dialog.getByLabelText("Find a reminder recipient"), {
        target: { value: "Juan" },
    });
    fireEvent.click(
        await dialog.findByRole("button", { name: /Juan Cruz.*Select/ }),
    );
    return dialog;
}

it("sends an account reminder immediately through the shared backend", async () => {
    const api = reminderAPI();
    await mount(api.fetcher, "/reminders");
    const dialog = await openAccountReminder();
    fireEvent.change(dialog.getByLabelText("Your message"), {
        target: { value: "Hi Juan, please update me about dinner." },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Send Now" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.sends).toHaveLength(1);
    expect(api.sends[0].body).toMatchObject({
        delivery: "now",
        debt_id: record().id,
        recipient_id: other.id,
        message: "Hi Juan, please update me about dinner.",
        client_id: expect.any(String),
    });
    expect(api.sends[0].key).toBe(api.sends[0].body.client_id);
    expect(api.saves).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /^Sent/ }));
    expect(await screen.findByText("Sent to account")).toBeTruthy();
});

it("schedules an account reminder with a precise time and zone for automatic delivery", async () => {
    const api = reminderAPI();
    await mount(api.fetcher, "/reminders");
    const dialog = await openAccountReminder();
    fireEvent.change(dialog.getByLabelText("Delivery timing"), {
        target: { value: "later" },
    });
    fireEvent.change(dialog.getByLabelText("Delivery date and time"), {
        target: { value: "2099-01-01T09:30" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Schedule reminder" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.sends).toHaveLength(1);
    expect(api.sends[0].body).toMatchObject({
        delivery: "later",
        timezone: "Asia/Manila",
        scheduled_at: "2099-01-01T01:30:00.000Z",
    });
    expect(api.serverReminders[0].status).toBe("scheduled");
    expect(api.saves).toHaveLength(0);
    expect(await screen.findByText("Automatic delivery")).toBeTruthy();
});

it("allows account reminders only for accepted outstanding debts where the viewer is creditor", async () => {
    const api = reminderAPI({
        debts: [
            record(),
            record({ id: "settled", status: "acknowledged", outstanding: 0 }),
            record({
                id: "incoming",
                creditor: other,
                debtor: identity,
                status: "acknowledged",
                outstanding: 50000,
            }),
            record({ id: "cancelled", status: "cancelled" }),
        ],
    });
    await mount(api.fetcher, "/reminders");
    const dialog = await openAccountReminder();
    expect(dialog.getByText(/There is no accepted shared debt/)).toBeTruthy();
    expect(
        (
            dialog.getByRole("button", {
                name: "Send Now",
            }) as HTMLButtonElement
        ).disabled,
    ).toBe(true);
    expect(
        dialog.getByLabelText("Related utang").querySelectorAll("option"),
    ).toHaveLength(1);
    expect(api.sends).toHaveLength(0);
});

it("shows account reminder failures without claiming delivery and allows retry with the same request key", async () => {
    const api = reminderAPI({ reminders: [accountDraft()], failSend: true });
    await mount(api.fetcher, "/reminders");
    await waitFor(() =>
        expect(
            (
                screen.getByRole("button", {
                    name: "Send to account",
                }) as HTMLButtonElement
            ).disabled,
        ).toBe(false),
    );
    fireEvent.click(
        await screen.findByRole("button", { name: "Send to account" }),
    );
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(api.sends).toHaveLength(1);
    expect(api.saves).toHaveLength(0);
    expect(screen.getByText(accountDraft().message!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send to account" }));
    await screen.findByText(/in their in-app notifications/);
    expect(api.sends).toHaveLength(2);
    expect(api.sends[0].key).toBe(api.sends[1].key);
    expect(api.saves[0].reminders[0].status).toBe("sent");
});

it("retries a failed history save using the delivery receipt without sending a second notification", async () => {
    const api = reminderAPI({ reminders: [accountDraft()], failSave: true });
    await mount(api.fetcher, "/reminders");
    await waitFor(() =>
        expect(
            (
                screen.getByRole("button", {
                    name: "Send to account",
                }) as HTMLButtonElement
            ).disabled,
        ).toBe(false),
    );
    fireEvent.click(
        await screen.findByRole("button", { name: "Send to account" }),
    );
    await waitFor(() => expect(api.sends).toHaveLength(1));
    expect(await screen.findByText(/history could not be saved/)).toBeTruthy();
    expect(
        (
            screen.getByRole("button", {
                name: "Edit reminder",
            }) as HTMLButtonElement
        ).disabled,
    ).toBe(true);
    expect(
        (screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement)
            .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save sent reminder" }));
    await screen.findByText(/in their in-app notifications/);
    expect(api.sends).toHaveLength(1);
    expect(api.saves[0].reminders[0].status).toBe("sent");
});

it("keeps private and account follow-ups in the same list and preserves private scheduling", async () => {
    const api = reminderAPI({ reminders: [accountDraft()] });
    await mount(api.fetcher, "/reminders");
    fireEvent.click(
        await screen.findByRole("button", { name: "Schedule reminder" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    expect(
        (dialog.getByLabelText("Reminder recipient") as HTMLSelectElement)
            .value,
    ).toBe("private");
    fireEvent.change(dialog.getByLabelText("Person"), {
        target: { value: "Manual friend" },
    });
    fireEvent.change(dialog.getByLabelText("Your message"), {
        target: { value: "My private reminder." },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Schedule reminder" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Manual friend")).toBeTruthy();
    expect(screen.getByText("Registered account")).toBeTruthy();
    expect(screen.getByText("Private follow-up")).toBeTruthy();
    expect(api.saves[0].reminders).toHaveLength(2);
    expect(api.saves[0].reminders[0].account).toBeUndefined();
    expect(api.sends).toHaveLength(0);
});

it("edits the scheduled account message and uses a new logical request ID", async () => {
    const draft = accountDraft();
    const api = reminderAPI({ reminders: [draft] });
    await mount(api.fetcher, "/reminders");
    fireEvent.click(
        await screen.findByRole("button", { name: "Edit reminder" }),
    );
    fireEvent.change(screen.getByLabelText("Reminder message"), {
        target: { value: "Updated personalized message." },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Save reminder changes" }),
    );
    await waitFor(() => expect(api.saves).toHaveLength(1));
    expect(api.saves[0].reminders[0].message).toBe(
        "Updated personalized message.",
    );
    expect(api.saves[0].reminders[0].account?.requestId).not.toBe(
        draft.account?.requestId,
    );
    await waitFor(() =>
        expect(screen.queryByLabelText("Reminder message")).toBeNull(),
    );
});

it("waits for shared debts to load before exposing reminder delivery actions", async () => {
    let complete!: (response: Response) => void;
    const waitForDebts = new Promise<Response>((resolve) => {
        complete = resolve;
    });
    const api = reminderAPI({ reminders: [accountDraft()], waitForDebts });
    await mount(api.fetcher, "/reminders");
    await waitFor(() =>
        expect(
            api.fetcher.mock.calls.some(([input]) =>
                new URL(String(input)).pathname.endsWith("/debts"),
            ),
        ).toBe(true),
    );
    expect(
        screen.queryByRole("button", { name: "Send to account" }),
    ).toBeNull();
    expect(
        screen.queryByRole("button", { name: "Schedule reminder" }),
    ).toBeNull();
    await act(async () =>
        complete(
            json([record({ status: "acknowledged", outstanding: 50000 })]),
        ),
    );
    expect(
        await screen.findByRole("button", { name: "Send to account" }),
    ).toBeTruthy();
});
