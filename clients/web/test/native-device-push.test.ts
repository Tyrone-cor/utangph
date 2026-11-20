// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
    registerNativePush,
    disableNativePush,
} from "../../mobile/src/devicePush";
import { useDevicePush } from "../../mobile/src/useDevicePush";

const device = vi.hoisted(() => ({
    user: "owner",
    values: new Map<string, string>(),
    platform: { OS: "android" },
    permissions: vi.fn(),
    ask: vi.fn(),
    channel: vi.fn(),
    token: vi.fn(),
    api: vi.fn(),
    foreground: undefined as undefined | ((state: string) => void),
    rotated: undefined as undefined | (() => void),
}));
vi.mock("react-native", () => ({
    Platform: device.platform,
    AppState: {
        addEventListener: (
            _event: string,
            callback: (value: string) => void,
        ) => {
            device.foreground = callback;
            return {
                remove: () => {
                    device.foreground = undefined;
                },
            };
        },
    },
}));
vi.mock("expo-notifications", () => ({
    AndroidImportance: { HIGH: 4 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
    getPermissionsAsync: device.permissions,
    requestPermissionsAsync: device.ask,
    setNotificationChannelAsync: device.channel,
    getExpoPushTokenAsync: device.token,
    addPushTokenListener: (callback: () => void) => {
        device.rotated = callback;
        return {
            remove: () => {
                device.rotated = undefined;
            },
        };
    },
}));
vi.mock("expo-secure-store", () => ({
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: "device-only",
    getItemAsync: async (key: string) => device.values.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
        device.values.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
        device.values.delete(key);
    },
}));
vi.mock("../../mobile/src/session", () => ({
    session: {
        getSnapshot: () => ({ user: { id: device.user } }),
        api: { request: device.api },
    },
}));
const subscription = "01KAXQ6PH4B7MYFWKXJPT6KEK5";
beforeEach(() => {
    vi.clearAllMocks();
    device.values.clear();
    device.user = "owner";
    device.platform.OS = "android";
    device.permissions.mockResolvedValue({ granted: true, canAskAgain: true });
    device.ask.mockResolvedValue({ granted: true, canAskAgain: true });
    device.channel.mockResolvedValue({});
    device.token.mockResolvedValue({ data: "ExponentPushToken[test_device]" });
    device.api.mockImplementation(async (path: string) =>
        path === "/push/config"
            ? { body: { data: { expo_enabled: true } } }
            : { body: { data: { id: subscription } } },
    );
});
afterEach(() => {
    vi.useRealTimers();
});

it("creates the Android channel before requesting permission and saves an account-scoped device subscription", async () => {
    device.permissions.mockResolvedValue({ granted: false, canAskAgain: true });
    await expect(registerNativePush("owner", true)).resolves.toMatchObject({
        status: "enabled",
    });
    expect(device.channel.mock.invocationCallOrder[0]).toBeLessThan(
        device.ask.mock.invocationCallOrder[0],
    );
    const [channelId, channelOptions] = device.channel.mock.calls[0];
    expect(channelId).toBe("debts");
    // Passing "default" here makes Expo look for a bundled custom sound file.
    expect(channelOptions).not.toHaveProperty("sound");
    expect(device.api).toHaveBeenCalledWith("/push/subscriptions", {
        method: "PUT",
        body: {
            kind: "expo",
            credentials: { token: "ExponentPushToken[test_device]" },
        },
    });
    expect(device.values.get("untangph.push.owner")).toBe(subscription);
    expect(device.values.get("untangph.push.preference.owner")).toBe("enabled");
});
it("does not prompt on automatic sync and gives a usable opt-in state", async () => {
    device.permissions.mockResolvedValue({ granted: false, canAskAgain: true });
    await expect(registerNativePush("owner", false)).resolves.toMatchObject({
        status: "permission",
    });
    expect(device.ask).not.toHaveBeenCalled();
    expect(device.token).not.toHaveBeenCalled();
});
it("handles revoked permission, retires the old subscription, and directs the user to phone settings", async () => {
    device.values.set("untangph.push.owner", subscription);
    device.permissions.mockResolvedValue({
        granted: false,
        canAskAgain: false,
    });
    await expect(registerNativePush("owner", true)).resolves.toMatchObject({
        status: "blocked",
    });
    expect(device.ask).not.toHaveBeenCalled();
    expect(device.api).toHaveBeenCalledWith(
        `/push/subscriptions/${subscription}`,
        { method: "DELETE" },
    );
    expect(device.values.has("untangph.push.owner")).toBe(false);
});
it("supports provisional iOS permission without an Android channel", async () => {
    device.platform.OS = "ios";
    device.permissions.mockResolvedValue({
        granted: false,
        canAskAgain: true,
        ios: { status: 3 },
    });
    await expect(registerNativePush("owner", false)).resolves.toMatchObject({
        status: "enabled",
    });
    expect(device.ask).not.toHaveBeenCalled();
    expect(device.channel).not.toHaveBeenCalled();
});
it("remembers an explicit disable through future refreshes and allows re-enabling", async () => {
    await registerNativePush("owner", true);
    await disableNativePush("owner");
    device.api.mockClear();
    device.token.mockClear();
    await expect(registerNativePush("owner", false)).resolves.toMatchObject({
        status: "disabled",
    });
    expect(device.api).not.toHaveBeenCalled();
    expect(device.token).not.toHaveBeenCalled();
    await expect(registerNativePush("owner", true)).resolves.toMatchObject({
        status: "enabled",
    });
});
it("unregisters on sign-out while retaining the choice for the next sign-in", async () => {
    await registerNativePush("owner", true);
    await disableNativePush("owner", false);
    expect(device.values.has("untangph.push.owner")).toBe(false);
    expect(device.values.get("untangph.push.preference.owner")).toBe("enabled");
    await expect(registerNativePush("owner", false)).resolves.toMatchObject({
        status: "enabled",
    });
});
it("retires the old token after rotation and retains it for cleanup if deletion fails", async () => {
    const old = "01KAXQ6PH4B7MYFWKXJPT6KEK7";
    device.values.set("untangph.push.owner", old);
    device.api.mockImplementation(async (path: string) => {
        if (path.endsWith(old)) throw new Error("Offline");
        return path === "/push/config"
            ? { body: { data: { expo_enabled: true } } }
            : { body: { data: { id: subscription } } };
    });
    await expect(registerNativePush("owner", false)).rejects.toThrow("Offline");
    expect(device.values.get("untangph.push.owner")).toBe(old);
    device.api.mockImplementation(async (path: string) =>
        path === "/push/config"
            ? { body: { data: { expo_enabled: true } } }
            : { body: { data: { id: subscription } } },
    );
    await registerNativePush("owner", false);
    expect(device.values.get("untangph.push.owner")).toBe(subscription);
});
it("times out stalled token acquisition without issuing a late registration", async () => {
    vi.useFakeTimers();
    let finish!: (value: { data: string }) => void;
    device.token.mockReturnValue(
        new Promise((resolve) => {
            finish = resolve;
        }),
    );
    const registration = registerNativePush("owner", true);
    const assertion = expect(registration).rejects.toThrow("took too long");
    await vi.advanceTimersByTimeAsync(20001);
    await assertion;
    finish({ data: "ExponentPushToken[late_device]" });
    await Promise.resolve();
    expect(device.api).not.toHaveBeenCalledWith(
        "/push/subscriptions",
        expect.anything(),
    );
});
it("does not register a token for an account that signed out while token acquisition was pending", async () => {
    let finish!: (value: { data: string }) => void;
    device.token.mockReturnValue(
        new Promise((resolve) => {
            finish = resolve;
        }),
    );
    const registration = registerNativePush("owner", true);
    await waitFor(() => expect(device.token).toHaveBeenCalled());
    device.user = "other";
    finish({ data: "ExponentPushToken[test_device]" });
    await expect(registration).rejects.toThrow("Sign in again");
    expect(device.api).not.toHaveBeenCalledWith(
        "/push/subscriptions",
        expect.anything(),
    );
});
it("does not claim registration when the backend is unavailable or returns an incomplete subscription", async () => {
    device.api.mockResolvedValueOnce({
        body: { data: { expo_enabled: false } },
    });
    await expect(registerNativePush("owner", true)).resolves.toMatchObject({
        status: "unavailable",
    });
    expect(device.token).not.toHaveBeenCalled();
    device.api
        .mockResolvedValueOnce({ body: { data: { expo_enabled: true } } })
        .mockResolvedValueOnce({ body: { data: {} } });
    await expect(registerNativePush("owner", true)).rejects.toThrow(
        "could not be confirmed",
    );
    expect(device.values.size).toBe(0);
});
it("re-registers after sign-in, foregrounding, and native token rotation and cleans up listeners", async () => {
    const hook = renderHook(() => useDevicePush("owner"));
    await waitFor(() => expect(hook.result.current.status).toBe("enabled"));
    const puts = () =>
        device.api.mock.calls.filter(([path]) => path === "/push/subscriptions")
            .length;
    expect(puts()).toBe(1);
    await act(async () => device.foreground?.("active"));
    await waitFor(() => expect(puts()).toBe(2));
    await act(async () => device.rotated?.());
    await waitFor(() => expect(puts()).toBe(3));
    hook.unmount();
    expect(device.foreground).toBeUndefined();
    expect(device.rotated).toBeUndefined();
});
