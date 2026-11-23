// @vitest-environment jsdom
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { AuthProvider } from "@untangph/auth/react";
import { session } from "../../mobile/src/session";
import App from "../../mobile/App";
import { ChangePinSettings } from "../../mobile/src/PinSecurity";

const native = vi.hoisted(() => ({
    fetcher: vi.fn<typeof fetch>(),
    stateChange: undefined as undefined | ((state: string) => void),
}));
vi.mock("../../mobile/src/session", async () => {
    const { Session, createMemoryStorage } = await import("@untangph/auth");
    const storage = createMemoryStorage();
    await storage.write({ token: "native-token", expiresAt: null });
    return {
        session: new Session(
            storage,
            "https://api.example.test/v1",
            native.fetcher,
        ),
    };
});
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("../../mobile/src/AuthScreen", () => ({
    AuthScreen: () => createElement("div", null, "Sign in"),
    Brand: () => createElement("span", null, "UtangPH"),
}));
vi.mock("../../mobile/src/WorkspaceApp", () => ({
    WorkspaceApp: () => createElement("div", null, "Private workspace"),
}));
vi.mock("../../mobile/src/Avatar", () => ({
    AvatarProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../../mobile/src/Icons", () => ({
    Icon: () => null,
    WalletLogo: () => null,
}));
vi.mock("../../mobile/src/KeyboardScrollView", () => ({
    KeyboardScrollView: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
}));
vi.mock("react-native-safe-area-context", () => ({
    SafeAreaView: ({ children }: { children: ReactNode }) => children,
    SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("react-native", () => ({
    ActivityIndicator: () => null,
    View: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
    Text: ({ children }: { children: ReactNode }) =>
        createElement("span", null, children),
    AppState: {
        addEventListener: (
            _event: string,
            callback: (state: string) => void,
        ) => {
            native.stateChange = callback;
            return {
                remove: () => {
                    native.stateChange = undefined;
                },
            };
        },
    },
    Linking: {
        getInitialURL: async () => null,
        addEventListener: () => ({ remove() {} }),
    },
}));
vi.mock("../../mobile/src/ui", () => ({
    s: {},
    colors: {},
    Card: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
    Heading: ({ title, subtitle }: { title: string; subtitle?: string }) =>
        createElement("div", null, createElement("h1", null, title), subtitle),
    Notice: ({ children }: { children: ReactNode }) =>
        children ? createElement("div", { role: "alert" }, children) : null,
    Field: ({
        label,
        value,
        onChangeText,
        editable,
        secureTextEntry,
        keyboardType,
    }: {
        label: string;
        value: string;
        onChangeText: (text: string) => void;
        editable?: boolean;
        secureTextEntry?: boolean;
        keyboardType?: string;
    }) =>
        createElement("input", {
            "aria-label": label,
            value,
            type: secureTextEntry ? "password" : "text",
            "data-keyboard": keyboardType,
            disabled: editable === false,
            onChange: (event: { target: { value: string } }) =>
                onChangeText(event.target.value),
        }),
    Button: ({
        title,
        busy,
        onPress,
    }: {
        title: string;
        busy?: boolean;
        onPress: () => void;
    }) => createElement("button", { disabled: busy, onClick: onPress }, title),
}));

const user = {
    id: "native-pin",
    name: "Ana",
    email: "ana@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};
const grant = {
    data: { has_pin: true },
    meta: { unlock_token: "native-unlock", expires_at: "2099-01-01T00:00:00Z" },
};
function transport() {
    native.fetcher.mockImplementation(async (url) => {
        if (String(url).endsWith("/auth/me"))
            return Response.json({ data: user });
        if (String(url).endsWith("/auth/pin/unlock"))
            return new Response(null, { status: 204 });
        return Response.json(grant);
    });
}
afterEach(() => {
    cleanup();
    session.lock();
    native.fetcher.mockReset();
});

it("requires a PIN on launch and relocks before a reopened mobile workspace or deep link can render", async () => {
    transport();
    render(<App />);
    const field = await screen.findByLabelText("Your 6-digit PIN");
    expect(field.getAttribute("type")).toBe("password");
    expect(field.getAttribute("data-keyboard")).toBe("number-pad");
    expect(screen.queryByText("Private workspace")).toBeNull();
    fireEvent.change(field, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    await screen.findByText("Private workspace");
    act(() => native.stateChange?.("background"));
    expect(screen.queryByText("Private workspace")).toBeNull();
    act(() => native.stateChange?.("active"));
    await screen.findByLabelText("Your 6-digit PIN");
    expect(session.getSnapshot().pinStatus).toBe("locked");
});

it("requires current PIN verification before a native PIN change and reports success", async () => {
    transport();
    native.fetcher.mockResolvedValueOnce(
        Response.json({
            data: user,
            meta: { token: "native-token", expires_at: null },
        }),
    );
    await session.login({
        email: user.email,
        password: "password",
        device_name: "android",
    });
    await session.verifyPin("123456");
    render(
        <AuthProvider session={session}>
            <ChangePinSettings />
        </AuthProvider>,
    );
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
    await waitFor(() =>
        expect(
            native.fetcher.mock.calls.some(
                ([url, options]) =>
                    String(url).endsWith("/auth/pin") &&
                    JSON.parse(String(options?.body)).current_pin === "123456",
            ),
        ).toBe(true),
    );
});
