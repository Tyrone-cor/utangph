// @vitest-environment jsdom
import { device } from "./native-platform";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiTimeoutError } from "@untangph/api-client";
import type { ReactNode } from "react";
import { addDebt, addGroup, createEmptyState } from "../../shared/finance";
import type { Workspace } from "../../mobile/src/useWorkspace";
import { WorkspaceApp } from "../../mobile/src/WorkspaceApp";
import { AuthScreen } from "../../mobile/src/AuthScreen";

const state = vi.hoisted(() => ({
    viewport: { width: 390, height: 844, scale: 3, fontScale: 1 },
    notificationResponse: undefined as
        | undefined
        | ((event: {
              notification: {
                  request: {
                      identifier: string;
                      content: { data: Record<string, unknown> };
                  };
              };
          }) => void),
    lastResponse: null as null | {
        notification: {
            request: {
                identifier: string;
                content: { data: Record<string, unknown> };
            };
        };
    },
    workspace: null as unknown as Workspace,
    session: {
        api: {
            request: vi.fn(),
            auth: { resetPassword: vi.fn(), forgotPassword: vi.fn() },
        },
        refresh: vi.fn(),
        sendVerification: vi.fn(),
        login: vi.fn(),
        register: vi.fn(),
    },
    user: {
        id: "owner",
        name: "Ana Cruz",
        public_display_name: "Ana",
        email: "ana@example.test",
        username: "ana_cruz",
        email_verified_at: "2026-11-01",
        public_avatar: "data:image/png;base64,cGhvdG8=",
    },
}));
vi.mock("@untangph/auth/react", () => ({
    useAuth: () => ({ user: state.user, session: state.session }),
}));
vi.mock("../../mobile/src/useWorkspace", () => ({
    useWorkspace: () => state.workspace,
}));
vi.mock("../../mobile/src/notifications", () => ({
    disableNativePush: vi.fn(),
    registerNativePush: vi.fn(),
}));
vi.mock("../../mobile/src/useDevicePush", () => ({
    useDevicePush: () => ({
        status: "enabled",
        message: "Push notifications are enabled on this device.",
        busy: false,
        enable: vi.fn(),
        disable: vi.fn(),
        refresh: vi.fn(),
    }),
}));
vi.mock("../../mobile/src/Avatar", () => ({ Avatar: () => null }));
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock("expo-notifications", () => ({
    addNotificationReceivedListener: () => ({ remove() {} }),
    addNotificationResponseReceivedListener: (
        callback: typeof state.notificationResponse,
    ) => {
        state.notificationResponse = callback;
        return {
            remove() {
                state.notificationResponse = undefined;
            },
        };
    },
    addPushTokenListener: () => ({ remove() {} }),
    getLastNotificationResponseAsync: async () => state.lastResponse,
    clearLastNotificationResponseAsync: async () => {},
}));
vi.mock("react-native-safe-area-context", async () => {
    const { createElement } = await import("react");
    return {
        SafeAreaView: ({ children }: { children: ReactNode }) =>
            createElement("div", null, children),
    };
});
vi.mock("react-native", async () => {
    const { createElement, forwardRef, useImperativeHandle } =
        await import("react");
    const View = ({
        children,
        accessibilityRole,
        accessibilityLabel,
        accessibilityElementsHidden,
    }: {
        children: ReactNode;
        accessibilityRole?: string;
        accessibilityLabel?: string;
        accessibilityElementsHidden?: boolean;
    }) =>
        createElement(
            "div",
            {
                role: accessibilityRole,
                "aria-label": accessibilityLabel,
                hidden: accessibilityElementsHidden,
            },
            children,
        );
    return {
        View,
        useWindowDimensions: () => state.viewport,
        AccessibilityInfo: {
            isReduceMotionEnabled: async () => true,
            addEventListener: () => ({ remove() {} }),
        },
        Animated: {
            View,
            Value: class {
                setValue() {}
            },
            timing: () => ({ start() {}, stop() {} }),
        },
        Text: ({
            children,
            accessibilityRole,
        }: {
            children: ReactNode;
            accessibilityRole?: string;
        }) =>
            createElement(
                "span",
                {
                    role:
                        accessibilityRole === "header"
                            ? "heading"
                            : accessibilityRole,
                },
                children,
            ),
        Pressable: ({
            children,
            onPress,
            disabled,
            accessibilityRole,
            accessibilityLabel,
            accessibilityState,
        }: {
            children: ReactNode;
            onPress: () => void;
            disabled?: boolean;
            accessibilityRole?: string;
            accessibilityLabel?: string;
            accessibilityState?: {
                selected?: boolean;
                checked?: boolean;
                expanded?: boolean;
            };
        }) =>
            createElement(
                "button",
                {
                    role: accessibilityRole,
                    "aria-label": accessibilityLabel,
                    "aria-selected": accessibilityState?.selected,
                    "aria-checked": accessibilityState?.checked,
                    "aria-expanded": accessibilityState?.expanded,
                    disabled,
                    onClick: onPress,
                },
                children,
            ),
        TextInput: ({
            accessibilityLabel,
            value,
            onChangeText,
            editable,
            secureTextEntry,
        }: {
            accessibilityLabel: string;
            value: string;
            onChangeText: (value: string) => void;
            editable?: boolean;
            secureTextEntry?: boolean;
        }) =>
            createElement("input", {
                "aria-label": accessibilityLabel,
                value,
                disabled: editable === false,
                type: secureTextEntry ? "password" : "text",
                onChange: (event: { target: { value: string } }) =>
                    onChangeText(event.target.value),
            }),
        ScrollView: forwardRef(function Scroll(
            { children }: { children: ReactNode },
            ref,
        ) {
            useImperativeHandle(ref, () => ({ scrollTo() {} }));
            return createElement("div", null, children);
        }),
        Modal: ({ children }: { children: ReactNode }) =>
            createElement("div", { role: "dialog" }, children),
        KeyboardAvoidingView: View,
        Keyboard: {
            dismiss() {},
            addListener: () => ({ remove() {} }),
            metrics: () => undefined,
            isVisible: () => false,
        },
        RefreshControl: () => null,
        ActivityIndicator: () => createElement("span", null, "Loading"),
        Image: () => null,
        Switch: () => null,
        StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
        Platform: { OS: "android" },
        BackHandler: { addEventListener: () => ({ remove() {} }) },
        Alert: { alert: vi.fn() },
        Share: { share: vi.fn(async () => {}) },
    };
});

beforeEach(() => {
    vi.clearAllMocks();
    state.lastResponse = null;
    state.viewport = { width: 390, height: 844, scale: 3, fontScale: 1 };
    const record = addGroup(
        addDebt(
            createEmptyState({
                name: "Ana Cruz",
                displayName: "Ana",
                email: "ana@example.test",
            }),
            {
                person: "Bea",
                description: "Lunch",
                amount: 10000,
                direction: "lent",
            },
        ),
        {
            name: "Weekend crew",
            category: "Friends",
            description: "Good days",
            members: ["You", "Bea"],
        },
    );
    state.workspace = {
        state: record,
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
    state.session.api.request.mockResolvedValue({ body: {} });
    state.session.refresh.mockResolvedValue(undefined);
});
afterEach(() => cleanup());
const renderApp = () =>
    render(<WorkspaceApp link={null} clearLink={vi.fn()} />);

it("opens a cold-start push in the authenticated debt and marks that notification read once", async () => {
    const debtId = "01KAXQ6PH4B7MYFWKXJPT6KEK5";
    const noticeId = "01KAXQ6PH4B7MYFWKXJPT6KEK7";
    state.workspace.state.debts[0].id = `linked-${debtId}`;
    const response = {
        notification: {
            request: {
                identifier: "push-1",
                content: {
                    data: {
                        recipient_id: "owner",
                        debt_id: debtId,
                        notification_id: noticeId,
                    },
                },
            },
        },
    };
    state.lastResponse = response;
    renderApp();
    await screen.findByText("Payment history");
    expect(state.workspace.readNotifications).toHaveBeenCalledWith([
        `account-${noticeId}`,
    ]);
    state.notificationResponse?.(response);
    expect(state.workspace.readNotifications).toHaveBeenCalledOnce();
    expect(state.workspace.refresh).toHaveBeenCalledOnce();
});

it("ignores a stored push for an account that is no longer signed in", async () => {
    state.lastResponse = {
        notification: {
            request: {
                identifier: "previous-account",
                content: {
                    data: {
                        recipient_id: "other",
                        debt_id: "01KAXQ6PH4B7MYFWKXJPT6KEK5",
                    },
                },
            },
        },
    };
    renderApp();
    await waitFor(() => expect(state.notificationResponse).toBeDefined());
    expect(screen.queryByText("Payment history")).toBeNull();
    expect(state.workspace.readNotifications).not.toHaveBeenCalled();
});

it("navigates all five tabs and the report page with real native screen components", () => {
    renderApp();
    expect(screen.getByRole("heading", { name: "Hello, Ana." })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Utang" }));
    expect(screen.getByText("Utang tracker")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Groups" }));
    expect(screen.getByText("Your groups")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Reminders" }));
    expect(screen.getByRole("heading", { name: "Reminders" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: /Reports & insights/ }));
    expect(
        screen.getByRole("heading", { name: "Reports & insights" }),
    ).toBeTruthy();
});

it("returns from secondary pages to their originating tab", () => {
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: /Reports & insights/ }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(
        screen.getByRole("tab", { name: "More" }).getAttribute("aria-selected"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Hello, Ana." })).toBeTruthy();
});

it("masks and restores dashboard balances without changing the saved ledger", () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Hide balances" }));
    expect(screen.getAllByText("••••")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Show balances" }));
    expect(screen.queryByText("••••")).toBeNull();
    expect(state.workspace.save).not.toHaveBeenCalled();
});

it("keeps account edits when a settings section is collapsed and reopened", () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    const section = screen.getByRole("button", { name: "Account identity" });
    expect(section.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(section);
    fireEvent.change(screen.getByLabelText("Public display name"), {
        target: { value: "Ana C." },
    });
    fireEvent.click(section);
    expect(
        screen.queryByRole("button", { name: "Save account identity" }),
    ).toBeNull();
    fireEvent.click(section);
    expect(
        (screen.getByLabelText("Public display name") as HTMLInputElement)
            .value,
    ).toBe("Ana C.");
    expect(state.session.api.request).not.toHaveBeenCalled();
});

it("backs out of a nested payment sheet and prevents dismissal during a save", () => {
    const view = renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Bea, Lunch/ }));
    fireEvent.click(screen.getByRole("button", { name: "Record a payment" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText("Payment history")).toBeTruthy();
    state.workspace.busy = true;
    view.rerender(<WorkspaceApp link={null} clearLink={vi.fn()} />);
    expect(
        (screen.getByRole("button", { name: "Close" }) as HTMLButtonElement)
            .disabled,
    ).toBe(true);
    state.workspace.busy = false;
    view.rerender(<WorkspaceApp link={null} clearLink={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps all primary routes and record controls reachable with large text on a narrow phone", () => {
    state.viewport = { width: 320, height: 640, scale: 2, fontScale: 1.5 };
    renderApp();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: /Bea, Lunch/ }));
    expect(
        screen.getByRole("button", { name: "Record a payment" }),
    ).toBeTruthy();
});

it("reveals and hides the password while preserving its value", () => {
    render(<AuthScreen clearReset={vi.fn()} />);
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    fireEvent.change(password, { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.type).toBe("text");
    expect(password.value).toBe("example-password");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password.type).toBe("password");
});

it("opens a debt, saves a payment, and returns to its details", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: /Bea, Lunch/ }));
    fireEvent.click(screen.getByRole("button", { name: "Record a payment" }));
    fireEvent.change(screen.getByLabelText("Payment amount (PHP)"), {
        target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    await waitFor(() => expect(state.workspace.save).toHaveBeenCalledOnce());
    expect(screen.queryByLabelText("Payment amount (PHP)")).toBeNull();
    expect(screen.getByText("Payment history")).toBeTruthy();
});

it("retains a debt deep link until the workspace is ready", () => {
    state.workspace.ready = false;
    const clear = vi.fn();
    const link = {
        type: "debt" as const,
        id: state.workspace.state.debts[0].id,
    };
    const view = render(<WorkspaceApp link={link} clearLink={clear} />);
    expect(clear).not.toHaveBeenCalled();
    state.workspace.ready = true;
    view.rerender(<WorkspaceApp link={link} clearLink={clear} />);
    expect(clear).toHaveBeenCalledOnce();
    expect(screen.getByText("Payment history")).toBeTruthy();
});

it("searches payment references and opens a group directly from global search", async () => {
    state.workspace.state.debts[0].payments = [
        {
            id: "payment",
            amount: 100,
            method: "GCash",
            date: "2026-11-01",
            status: "submitted",
            reference: "GCASH-8427",
        },
    ];
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(
        screen.getByLabelText("Search people, expenses, payments, and groups"),
        { target: { value: "GCASH-8427" } },
    );
    expect(
        within(screen.getByRole("dialog")).getByRole("button", {
            name: /Bea, Lunch/,
        }),
    ).toBeTruthy();
    fireEvent.change(
        screen.getByLabelText("Search people, expenses, payments, and groups"),
        { target: { value: "Weekend crew" } },
    );
    fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
            name: "Weekend crew · 2 members",
        }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Group members")).toBeTruthy();
    expect(screen.getByText("Your group settlement plan")).toBeTruthy();
});

it("prevents removing a group member with a balance and adds unique members", async () => {
    const group = state.workspace.state.groups[0];
    state.workspace.state.debts[0].groupId = group.id;
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Groups" }));
    fireEvent.click(
        screen.getByRole("button", { name: /Weekend crew Friends/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Bea" }));
    expect(
        screen.getByText(/Settle this member’s outstanding balance/),
    ).toBeTruthy();
    expect(state.workspace.save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("New member name"), {
        target: { value: "Miguel" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add member" }));
    await waitFor(() => expect(state.workspace.save).toHaveBeenCalledOnce());
    expect(
        vi.mocked(state.workspace.save).mock.calls[0][0].groups[0].members,
    ).toEqual(["You", "Bea", "Miguel"]);
});

it("removes the public photo and keeps account security and JSON export available", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    fireEvent.click(screen.getByRole("button", { name: "Account identity" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    fireEvent.click(
        screen.getByRole("button", { name: "Save account identity" }),
    );
    await waitFor(() =>
        expect(state.session.api.request).toHaveBeenCalledWith(
            "/account/profile",
            expect.objectContaining({
                body: expect.objectContaining({ avatar: null }),
            }),
        ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Account & security" }));
    await waitFor(() =>
        expect(
            screen
                .getByRole("button", { name: "Change password" })
                .hasAttribute("disabled"),
        ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() =>
        expect(state.session.api.auth.forgotPassword).toHaveBeenCalledWith(
            state.user.email,
        ),
    );
    let exported = "";
    device.share.mockImplementationOnce(async () => {
        exported = [...device.files.values()][0].contents;
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Download complete workspace" }),
    );
    await waitFor(() => expect(exported).toContain("Weekend crew"));
    expect(JSON.parse(exported).debts[0].description).toBe("Lunch");
});

it("sends a saved account reminder once and retries saving its delivery history", async () => {
    state.workspace.state.reminders = [
        {
            id: "draft",
            title: "Lunch follow-up",
            person: "Bea",
            message: "Friendly follow-up",
            date: "2026-11-20",
            status: "scheduled",
            channel: "in-app",
            account: {
                recipientId: "other",
                sharedDebtId: "shared",
                requestId: "stable-id",
            },
        },
    ];
    state.workspace.debts = [
        {
            id: "shared",
            creditor: { id: "owner" },
            debtor: { id: "other" },
            status: "acknowledged",
            outstanding: 10000,
        },
    ] as Workspace["debts"];
    state.session.api.request.mockResolvedValue({
        body: {
            data: {
                id: "notice",
                kind: "reminder",
                debt_id: "shared",
                sender_id: "owner",
                message: "Friendly follow-up",
                created_at: "2026-11-20T01:00:00Z",
            },
        },
    });
    state.workspace.save = vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
    renderApp();
    fireEvent.click(screen.getByRole("tab", { name: "Reminders" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to account" }));
    await screen.findByText(/Retry to save its history safely/);
    fireEvent.click(
        screen.getByRole("button", { name: "Save delivery history" }),
    );
    await waitFor(() => expect(state.workspace.save).toHaveBeenCalledTimes(2));
    expect(state.session.api.request).toHaveBeenCalledOnce();
    expect(state.session.api.request).toHaveBeenCalledWith(
        "/debts/shared/reminders",
        expect.objectContaining({
            idempotencyKey: "stable-id",
            body: {
                message: "Friendly follow-up",
                client_id: "stable-id",
                recipient_id: "other",
            },
        }),
    );
    expect(
        vi.mocked(state.workspace.save).mock.calls[1][0].reminders[0].account
            ?.notificationId,
    ).toBe("notice");
});

it("preserves the required avatar field when changing public identity", async () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Your account" }));
    fireEvent.click(screen.getByRole("button", { name: "Account identity" }));
    fireEvent.change(screen.getByLabelText("Public display name"), {
        target: { value: "Ana C." },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Save account identity" }),
    );
    await waitFor(() =>
        expect(state.session.api.request).toHaveBeenCalledWith(
            "/account/profile",
            {
                method: "PUT",
                body: {
                    username: "ana_cruz",
                    display_name: "Ana C.",
                    avatar: state.user.public_avatar,
                },
            },
        ),
    );
});

it("keeps an unsuccessful form open with its entered values", async () => {
    state.workspace.save = vi.fn(async () => false);
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Add utang" }));
    fireEvent.change(screen.getByLabelText("Person"), {
        target: { value: "Miguel" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
        target: { value: "Coffee" },
    });
    fireEvent.change(screen.getByLabelText("Amount (PHP)"), {
        target: { value: "125" },
    });
    fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
            name: "Add utang",
        }),
    );
    await waitFor(() => expect(state.workspace.save).toHaveBeenCalledOnce());
    expect((screen.getByLabelText("Person") as HTMLInputElement).value).toBe(
        "Miguel",
    );
});

it("re-enables sign in and preserves credentials after a request times out", async () => {
    state.session.login
        .mockRejectedValueOnce(new ApiTimeoutError(15000))
        .mockResolvedValueOnce(undefined);
    render(<AuthScreen clearReset={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "ana@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "example-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in →" }));
    await waitFor(() =>
        expect(
            screen.getByText(/API did not respond within 15 seconds/),
        ).toBeTruthy(),
    );
    const button = screen.getByRole("button", {
        name: "Sign in →",
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(
        (screen.getByLabelText("Email address") as HTMLInputElement).value,
    ).toBe("ana@example.test");
    fireEvent.click(button);
    await waitFor(() => expect(state.session.login).toHaveBeenCalledTimes(2));
});

it("requires the mobile registration PIN step and a matching confirmation", async () => {
    state.session.register.mockResolvedValueOnce(undefined);
    render(<AuthScreen clearReset={vi.fn()} />);
    fireEvent.click(
        screen.getByRole("button", { name: "New here? Create an account" }),
    );
    fireEvent.change(screen.getByLabelText("Your name"), {
        target: { value: "Ana Cruz" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
        target: { value: "ana@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "secret-password" },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Continue to PIN setup" }),
    );
    expect(state.session.register).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Create your 6-digit PIN"), {
        target: { value: "012345" },
    });
    fireEvent.change(screen.getByLabelText("Confirm your PIN"), {
        target: { value: "012346" },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Create your account →" }),
    );
    await screen.findByText("Your PINs do not match. Please try again.");
    expect(state.session.register).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm your PIN"), {
        target: { value: "012345" },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Create your account →" }),
    );
    await waitFor(() =>
        expect(state.session.register).toHaveBeenCalledWith(
            expect.objectContaining({
                pin: "012345",
                pin_confirmation: "012345",
            }),
            expect.any(String),
        ),
    );
});

it("submits a native password reset link only after matching confirmation", async () => {
    const clear = vi.fn();
    state.session.api.auth.resetPassword.mockResolvedValue({
        message: "Password changed.",
    });
    render(
        <AuthScreen
            reset={{
                type: "reset",
                email: "ana@example.test",
                token: "reset-token",
            }}
            clearReset={clear}
        />,
    );
    fireEvent.change(screen.getByLabelText("New password"), {
        target: { value: "new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
        target: { value: "different-password" },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Save new password →" }),
    );
    expect(state.session.api.auth.resetPassword).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
        target: { value: "new-password" },
    });
    fireEvent.click(
        screen.getByRole("button", { name: "Save new password →" }),
    );
    await waitFor(() =>
        expect(state.session.api.auth.resetPassword).toHaveBeenCalledWith({
            email: "ana@example.test",
            token: "reset-token",
            password: "new-password",
            password_confirmation: "new-password",
        }),
    );
    expect(clear).toHaveBeenCalledOnce();
});
