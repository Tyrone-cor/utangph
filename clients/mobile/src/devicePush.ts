import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { session } from "./session";

export type PushStatus = {
    status: "enabled" | "disabled" | "permission" | "blocked" | "unavailable";
    message: string;
};
const subscriptionKey = (id: string) => `untangph.push.${id}`;
const preferenceKey = (id: string) => `untangph.push.preference.${id}`;
const options = {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
let pending: Promise<unknown> = Promise.resolve();

function serialize<T>(action: () => Promise<T>): Promise<T> {
    const next = pending.then(action, action);
    pending = next.catch(() => {});
    return next;
}
function checkAccount(userId: string) {
    if (session.getSnapshot().user?.id !== userId)
        throw new Error("Sign in again before changing device notifications.");
}
function allowed(permission: Notifications.NotificationPermissionsStatus) {
    return (
        permission.granted ||
        permission.ios?.status ===
            Notifications.IosAuthorizationStatus.PROVISIONAL
    );
}
async function tokenWithDeadline() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            Notifications.getExpoPushTokenAsync({
                projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
            }),
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () =>
                        reject(
                            new Error(
                                "Connecting push notifications took too long. Check your connection and try again.",
                            ),
                        ),
                    20000,
                );
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}
async function removeSubscription(userId: string) {
    const id = await SecureStore.getItemAsync(subscriptionKey(userId));
    if (!id) return;
    checkAccount(userId);
    await session.api
        .request(`/push/subscriptions/${encodeURIComponent(id)}`, {
            method: "DELETE",
        })
        .catch((error) => {
            if (!(
                error &&
                typeof error === "object" &&
                "status" in error &&
                error.status === 404
            ))
                throw error;
        });
    await SecureStore.deleteItemAsync(subscriptionKey(userId));
}

export function registerNativePush(
    userId: string,
    askPermission: boolean,
): Promise<PushStatus> {
    return serialize(async () => {
        checkAccount(userId);
        if (
            !askPermission &&
            (await SecureStore.getItemAsync(preferenceKey(userId))) ===
                "disabled"
        )
            return {
                status: "disabled",
                message: "Push notifications are off on this device.",
            };
        const { body } = await session.api.request<{
            data: { expo_enabled: boolean };
        }>("/push/config");
        if (!body?.data.expo_enabled)
            return {
                status: "unavailable",
                message:
                    "Push notifications are not available yet. Your in-app updates are active.",
            };
        if (Platform.OS === "android")
            await Notifications.setNotificationChannelAsync("debts", {
                name: "Debt updates",
                importance: Notifications.AndroidImportance.HIGH,
                // Omit sound to use Android's default; strings name bundled custom sounds.
                vibrationPattern: [0, 250, 250, 250],
                lightColor: "#087f72",
            });
        let permission = await Notifications.getPermissionsAsync();
        if (!allowed(permission) && askPermission && permission.canAskAgain)
            permission = await Notifications.requestPermissionsAsync({
                ios: { allowAlert: true, allowSound: true, allowBadge: false },
            });
        checkAccount(userId);
        if (!allowed(permission)) {
            await removeSubscription(userId);
            return {
                status: permission.canAskAgain ? "permission" : "blocked",
                message: permission.canAskAgain
                    ? "Get debt, payment, and reminder alerts even when the app is closed."
                    : "Notifications are blocked in your phone settings. Allow them there, then return to the app.",
            };
        }
        const token = await tokenWithDeadline();
        if (!/^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]+\]$/.test(token.data))
            throw new Error(
                "This app build could not register for push notifications. Install the updated app and try again.",
            );
        checkAccount(userId);
        const { body: saved } = await session.api.request<{
            data: { id: string };
        }>("/push/subscriptions", {
            method: "PUT",
            body: { kind: "expo", credentials: { token: token.data } },
        });
        if (
            !saved?.data?.id ||
            !/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(saved.data.id)
        )
            throw new Error(
                "Device registration could not be confirmed. Please try again.",
            );
        checkAccount(userId);
        const previous = await SecureStore.getItemAsync(
            subscriptionKey(userId),
        );
        // Token rotation can create a new subscription; retire only this account's prior device token.
        if (previous && previous !== saved.data.id) {
            await session.api
                .request(
                    `/push/subscriptions/${encodeURIComponent(previous)}`,
                    { method: "DELETE" },
                )
                .catch((error) => {
                    if (!(
                        error &&
                        typeof error === "object" &&
                        "status" in error &&
                        error.status === 404
                    ))
                        throw error;
                });
        }
        await SecureStore.setItemAsync(
            subscriptionKey(userId),
            saved.data.id,
            options,
        );
        await SecureStore.setItemAsync(
            preferenceKey(userId),
            "enabled",
            options,
        );
        return {
            status: "enabled",
            message: "Push notifications are enabled on this device.",
        };
    });
}

export function disableNativePush(
    userId: string,
    remember = true,
): Promise<PushStatus> {
    return serialize(async () => {
        if (remember)
            await SecureStore.setItemAsync(
                preferenceKey(userId),
                "disabled",
                options,
            );
        await removeSubscription(userId);
        return {
            status: "disabled",
            message: "Push notifications are off on this device.",
        };
    });
}
