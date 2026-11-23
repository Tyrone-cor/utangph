// @vitest-environment jsdom
import { device } from "./native-platform";
import { createElement } from "react";
import type { ReactNode } from "react";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { addDebt, createEmptyState, today } from "../../shared/finance";
import type { AppState } from "../../shared/finance";
import type { Workspace } from "../../mobile/src/useWorkspace";
import {
    DebtForm,
    InviteForm,
    PaymentForm,
    ProfileForm,
    ReminderForm,
    SplitForm,
} from "../../mobile/src/forms";

const api = vi.hoisted(() => ({ request: vi.fn(), clear: vi.fn() }));
vi.mock("@untangph/auth/react", () => {
    const session = { api, clear: api.clear };
    const user = { id: "owner", email_verified_at: "2026-11-01" };
    return { useAuth: () => ({ user, session }) };
});
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock("../../mobile/src/Avatar", () => ({ Avatar: () => null }));
vi.mock("react-native", () => ({
    Image: () => null,
    Share: { share: vi.fn(async () => {}) },
    View: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
    Text: ({ children }: { children: ReactNode }) =>
        createElement("span", null, children),
    Pressable: ({
        children,
        onPress,
        disabled,
    }: {
        children: ReactNode;
        onPress: () => void;
        disabled?: boolean;
    }) => createElement("button", { onClick: onPress, disabled }, children),
}));
// Exercise the native forms through accessible controls without requiring a device renderer.
vi.mock("../../mobile/src/ui", () => ({
    s: {},
    Touch: ({
        children,
        onPress,
        disabled,
    }: {
        children: ReactNode;
        onPress: () => void;
        disabled?: boolean;
    }) => createElement("button", { onClick: onPress, disabled }, children),
    Card: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
    Badge: ({ label }: { label: string }) => createElement("span", null, label),
    Notice: ({ children }: { children: ReactNode }) =>
        children ? createElement("div", { role: "alert" }, children) : null,
    Field: ({
        label,
        value,
        onChangeText,
        editable,
    }: {
        label: string;
        value: string;
        onChangeText: (value: string) => void;
        editable?: boolean;
    }) =>
        createElement("input", {
            "aria-label": label,
            value,
            disabled: editable === false,
            onChange: (event: { target: { value: string } }) =>
                onChangeText(event.target.value),
        }),
    Button: ({
        title,
        onPress,
        disabled,
        busy,
    }: {
        title: string;
        onPress: () => void;
        disabled?: boolean;
        busy?: boolean;
    }) =>
        createElement(
            "button",
            { onClick: onPress, disabled: disabled || busy },
            title,
        ),
    Choice: ({
        label,
        value,
        options,
        onChange,
    }: {
        label?: string;
        value: string;
        options: { value: string; label: string }[];
        onChange: (value: string) => void;
    }) =>
        createElement(
            "div",
            { role: "group", "aria-label": label },
            options.map((option) =>
                createElement(
                    "button",
                    {
                        key: option.value,
                        "aria-pressed": value === option.value,
                        onClick: () => onChange(option.value),
                    },
                    option.label,
                ),
            ),
        ),
    Check: ({
        label,
        checked,
        onChange,
    }: {
        label: string;
        checked: boolean;
        onChange: (checked: boolean) => void;
    }) =>
        createElement("input", {
            type: "checkbox",
            "aria-label": label,
            checked,
            onChange: () => onChange(!checked),
        }),
}));

function workspace(
    state = createEmptyState({
        name: "Ana Cruz",
        displayName: "Ana",
        email: "ana@example.test",
    }),
): Workspace {
    return {
        state,
        debts: [],
        ready: true,
        loading: false,
        busy: false,
        error: "",
        message: "",
        sharingAvailable: true,
        conflict: false,
        refresh: vi.fn(async () => {}),
        save: vi.fn(async () => true),
        mutate: vi.fn(async () => null),
        readNotifications: vi.fn(async () => {}),
        setError: vi.fn(),
        setMessage: vi.fn(),
    };
}
const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    api.request.mockReset();
});

it("requires a verified account selection and explicit agreement before proposing a shared debt", async () => {
    const state = workspace();
    api.request.mockResolvedValue({
        body: [
            {
                id: "verified",
                display_name: "Bea",
                avatar: null,
                email_verified: true,
            },
            {
                id: "unverified",
                display_name: "Other Bea",
                avatar: null,
                email_verified: false,
            },
        ],
    });
    render(<DebtForm workspace={state} onDone={vi.fn()} />);
    fireEvent.click(
        screen.getByRole("button", { name: "Shared with an account" }),
    );
    fill("Find a registered account", "Bea");
    await waitFor(() =>
        expect(
            screen.getByRole("button", { name: /Bea Verified account/ }),
        ).toBeTruthy(),
    );
    expect(
        (
            screen.getByRole("button", {
                name: /Other Bea Email verification pending/,
            }) as HTMLButtonElement
        ).disabled,
    ).toBe(true);
    fireEvent.click(
        screen.getByRole("button", { name: /Bea Verified account/ }),
    );
    fill("Description", "Lunch");
    fill("Amount (PHP)", "150");
    expect(
        (
            screen.getByRole("button", {
                name: "Send debt proposal",
            }) as HTMLButtonElement
        ).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /I recognize Bea/ }));
    fireEvent.click(screen.getByRole("button", { name: "Send debt proposal" }));
    await waitFor(() => expect(state.mutate).toHaveBeenCalledOnce());
    expect(state.mutate).toHaveBeenCalledWith(
        "/debts",
        {
            counterparty_id: "verified",
            description: "Lunch",
            amount: 15000,
            direction: "lent",
            date: today(),
            due_date: null,
        },
        expect.any(String),
        true,
    );
    expect(state.save).not.toHaveBeenCalled();
});

it("retries an email-bound invitation with its original key and can revoke it", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            person: "Bea",
            description: "Lunch",
            amount: 15000,
            direction: "lent",
        }),
    );
    api.request
        .mockRejectedValueOnce(new TypeError("Network unavailable"))
        .mockResolvedValueOnce({
            body: {
                data: {
                    url: `https://app.example.test/invitations/${"a".repeat(64)}`,
                },
            },
        })
        .mockResolvedValueOnce({ body: { data: { url: null } } });
    render(
        <InviteForm
            workspace={state}
            onDone={vi.fn()}
            debt={state.state.debts[0]}
        />,
    );
    fill("Recipient email", "bea@example.test");
    fireEvent.click(
        screen.getByRole("checkbox", {
            name: /I confirm this is the intended/,
        }),
    );
    fireEvent.click(
        screen.getByRole("button", { name: "Create 7-day invitation" }),
    );
    await waitFor(() =>
        expect(screen.getByText(/We could not connect/)).toBeTruthy(),
    );
    fireEvent.click(
        screen.getByRole("button", { name: "Create 7-day invitation" }),
    );
    await waitFor(() =>
        expect(screen.getByLabelText("Private invitation link")).toBeTruthy(),
    );
    expect(api.request.mock.calls[0][1].idempotencyKey).toBe(
        api.request.mock.calls[1][1].idempotencyKey,
    );
    expect(api.request.mock.calls[1][1].body).toEqual({
        action: "create",
        source_record_id: state.state.debts[0].id,
        email: "bea@example.test",
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Revoke active invitation" }),
    );
    await waitFor(() =>
        expect(screen.queryByLabelText("Private invitation link")).toBeNull(),
    );
    expect(api.request.mock.calls[2][1].body.action).toBe("revoke");
});

it("saves equal splits in centavos with exact rounding and creates the user's tracker balances", async () => {
    const state = workspace();
    const done = vi.fn();
    render(<SplitForm workspace={state} onDone={done} />);
    fill("Bill title", "Dinner");
    fill("Other participants", "Bea, Miguel");
    fill("Bill amount (PHP)", "100.00");
    fireEvent.click(screen.getByRole("button", { name: "Save bill split" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    const saved = vi.mocked(state.save).mock.calls[0][0];
    expect(saved.bills[0].result.shares).toEqual({
        You: 3334,
        Bea: 3333,
        Miguel: 3333,
    });
    expect(saved.debts.map((d) => d.amount)).toEqual([3333, 3333]);
    expect(saved.debts.every((d) => d.billId === saved.bills[0].id)).toBe(true);
});

it("validates custom shares before allowing a write", async () => {
    const state = workspace();
    render(<SplitForm workspace={state} onDone={vi.fn()} />);
    fill("Bill title", "Dinner");
    fill("Other participants", "Bea");
    fill("Bill amount (PHP)", "100");
    fireEvent.click(screen.getByRole("button", { name: "By amount" }));
    fill("You (PHP)", "30");
    fill("Bea (PHP)", "20");
    fireEvent.click(screen.getByRole("button", { name: "Save bill split" }));
    await waitFor(() =>
        expect(screen.getByText(/Custom shares must equal/)).toBeTruthy(),
    );
    expect(state.save).not.toHaveBeenCalled();
});

it("blocks edits to private source records while an account proposal reserves them", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
        }),
    );
    state.debts = [
        {
            id: "proposal",
            status: "pending",
            source_record_id: state.state.debts[0].id,
            source_linked_at: null,
        },
    ] as Workspace["debts"];
    render(
        <DebtForm
            workspace={state}
            onDone={vi.fn()}
            debt={state.state.debts[0]}
        />,
    );
    fill("Description", "Changed lunch");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
        expect(
            screen.getByText(/reserved by an account proposal/),
        ).toBeTruthy(),
    );
    expect(state.save).not.toHaveBeenCalled();
});

it("supports itemized bills with multiple payers and preserves every centavo", async () => {
    const state = workspace();
    render(<SplitForm workspace={state} onDone={vi.fn()} />);
    fill("Bill title", "Coffee");
    fill("Other participants", "Bea");
    fireEvent.click(screen.getByRole("button", { name: "By item" }));
    fill("Item 1 name", "Lattes");
    fill("Item 1 amount (PHP)", "100");
    fireEvent.click(screen.getByRole("checkbox", { name: "You" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Bea" }));
    fireEvent.click(
        screen.getByRole("checkbox", { name: "More than one person paid" }),
    );
    fill("You paid (PHP)", "80");
    fill("Bea paid (PHP)", "20");
    fireEvent.click(screen.getByRole("button", { name: "Save bill split" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    const saved = vi.mocked(state.save).mock.calls[0][0];
    expect(saved.bills[0].result.transfers).toEqual([
        { from: "Bea", to: "You", amount: 3000 },
    ]);
});

it("creates personal records without putting them in another person's ledger", async () => {
    const state = workspace();
    render(<DebtForm workspace={state} onDone={vi.fn()} />);
    fill("Person", "Bea");
    fill("Description", "Lunch");
    fill("Amount (PHP)", "150.25");
    fireEvent.click(screen.getByRole("button", { name: "Add utang" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    expect(vi.mocked(state.save).mock.calls[0][0].debts[0]).toMatchObject({
        person: "Bea",
        amount: 15025,
        status: "private",
    });
    expect(state.mutate).not.toHaveBeenCalled();
});

it("rejects payments exceeding the balance left after pending submissions", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
        }),
    );
    const debt = {
        ...state.state.debts[0],
        payments: [
            {
                id: "pending",
                amount: 6000,
                status: "submitted" as const,
                method: "Cash",
                date: today(),
            },
        ],
    };
    state.state.debts = [debt];
    render(<PaymentForm workspace={state} onDone={vi.fn()} debt={debt} />);
    fill("Payment amount (PHP)", "50");
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    await waitFor(() =>
        expect(
            screen.getByText(/balance remaining after pending payments/),
        ).toBeTruthy(),
    );
    expect(state.save).not.toHaveBeenCalled();
});

it("preserves existing profile photos, payment QR codes, and unrelated preferences", async () => {
    const initial = workspace().state;
    initial.profile.avatar = "data:image/png;base64,cGhvdG8=";
    initial.profile.preferences = { theme: "system", reminders: true };
    initial.profile.paymentMethods = [
        {
            type: "GCash",
            name: "Ana",
            account: "09123456789",
            qr: "data:image/png;base64,cXI=",
        },
    ];
    const state = workspace(initial);
    render(<ProfileForm workspace={state} onDone={vi.fn()} />);
    fill("Workspace display name", "Ana C.");
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    const saved = vi.mocked(state.save).mock.calls[0][0];
    expect(saved.profile).toMatchObject({
        displayName: "Ana C.",
        avatar: initial.profile.avatar,
        preferences: initial.profile.preferences,
        paymentMethods: initial.profile.paymentMethods,
    });
});

it("stores immediate account reminders on the backend without a private history save", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            id: "linked-shared",
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
            status: "acknowledged",
            shared: { id: "shared", outstanding: 10000 },
        }),
    );
    state.debts = [
        {
            id: "shared",
            creditor: { id: "owner" },
            debtor: { id: "other" },
            status: "acknowledged",
            outstanding: 10000,
        },
    ] as Workspace["debts"];
    state.save = vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
    api.request.mockResolvedValue({
        body: {
            data: {
                id: "reminder",
                status: "sent",
                revision: 2,
                notification_id: "notification",
                kind: "reminder",
                debt_id: "shared",
                sender_id: "owner",
                created_at: "2026-11-20T00:00:00Z",
                message: "Personal message",
            },
        },
    });
    const done = vi.fn();
    render(
        <ReminderForm
            workspace={state}
            onDone={done}
            debt={state.state.debts[0]}
        />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send reminder" }));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(api.request).toHaveBeenCalledOnce();
    expect(api.request).toHaveBeenCalledWith(
        "/reminders",
        expect.objectContaining({
            body: expect.objectContaining({
                delivery: "now",
                debt_id: "shared",
                recipient_id: "other",
            }),
        }),
    );
    expect(state.save).not.toHaveBeenCalled();
    expect(state.refresh).toHaveBeenCalledOnce();
});

it("saves a selected profile photo without losing payment details, and supports removal", async () => {
    const initial = workspace().state;
    initial.profile.paymentMethods = [
        { type: "GCash", account: "09171234567", qr: "saved-qr" },
    ];
    const state = workspace(initial);
    device.library.mockResolvedValueOnce({
        canceled: false,
        assets: [
            { uri: "local/photo", width: 1200, height: 800, fileSize: 20000 },
        ],
    } as never);
    const release = vi.fn();
    device.manipulate.mockReturnValue({
        resize: vi.fn(),
        release,
        renderAsync: async () => ({
            release,
            saveAsync: async () => ({ base64: "cGhvdG8=" }),
        }),
    });
    render(<ProfileForm workspace={state} onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Change photo" }));
    await screen.findByRole("button", { name: "Remove photo" });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    expect(vi.mocked(state.save).mock.calls[0][0].profile).toMatchObject({
        avatar: "data:image/jpeg;base64,cGhvdG8=",
        paymentMethods: initial.profile.paymentMethods,
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
    expect(vi.mocked(state.save).mock.calls[1][0].profile.avatar).toBeNull();
});

it("saves payment evidence as pending without reducing the personal balance", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
        }),
    );
    device.files.set("receipt", {
        contents: "JVBERi0=",
        size: 100,
        type: "application/pdf",
    });
    device.document.mockResolvedValueOnce({
        canceled: false,
        assets: [
            {
                uri: "receipt",
                name: "receipt.pdf",
                mimeType: "application/pdf",
            },
        ],
    } as never);
    render(
        <PaymentForm
            workspace={state}
            debt={state.state.debts[0]}
            onDone={vi.fn()}
        />,
    );
    fireEvent.click(
        screen.getByRole("button", { name: "Add receipt or attachment" }),
    );
    await screen.findByRole("button", { name: "Open / save receipt.pdf" });
    fireEvent.click(
        screen.getByRole("checkbox", { name: "Save as pending for my review" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledOnce());
    const saved = vi.mocked(state.save).mock.calls[0][0].debts[0];
    expect(saved.payments[0]).toMatchObject({
        status: "submitted",
        attachment: {
            name: "receipt.pdf",
            data: "data:application/pdf;base64,JVBERi0=",
        },
    });
    expect(saved.payments.filter((p) => p.status === "confirmed")).toHaveLength(
        0,
    );
});

it("schedules future account reminders without sending them immediately", async () => {
    const state = workspace(
        addDebt(workspace().state, {
            id: "linked-shared",
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
            status: "acknowledged",
            shared: { id: "shared", outstanding: 10000 },
        }),
    );
    state.debts = [
        {
            id: "shared",
            creditor: { id: "owner" },
            debtor: { id: "other" },
            status: "acknowledged",
            outstanding: 10000,
        },
    ] as Workspace["debts"];
    api.request.mockResolvedValue({
        body: { data: { id: "scheduled", status: "scheduled", revision: 1 } },
    });
    render(
        <ReminderForm
            workspace={state}
            debt={state.state.debts[0]}
            onDone={vi.fn()}
        />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Schedule for Later" }));
    fill("Reminder date", "2099-01-01");
    fill("Reminder time (24-hour)", "09:30");
    fireEvent.click(screen.getByRole("button", { name: "Schedule reminder" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledOnce());
    expect(state.save).not.toHaveBeenCalled();
    expect(api.request).toHaveBeenCalledWith(
        "/reminders",
        expect.objectContaining({
            body: expect.objectContaining({
                delivery: "later",
                scheduled_at: "2099-01-01T01:30:00.000Z",
                timezone: "Asia/Manila",
                debt_id: "shared",
                recipient_id: "other",
            }),
        }),
    );
    await waitFor(() => expect(state.refresh).toHaveBeenCalledOnce());
});
