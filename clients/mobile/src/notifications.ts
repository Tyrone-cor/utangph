import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { session } from "./session";

const subscriptionKey = (id: string) => `untangph.push.${id}`;

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

export async function disableNativePush(userId: string) {
    const id = await SecureStore.getItemAsync(subscriptionKey(userId));
    if (!id) return;
    await session.api
        .request(`/push/subscriptions/${id}`, { method: "DELETE" })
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

export async function registerNativePush(
    userId: string,
    askPermission: boolean,
) {
    const { body } = await session.api.request<{
        data: { expo_enabled: boolean };
    }>("/push/config");
    if (!body?.data.expo_enabled)
        throw new Error(
            "Mobile push is awaiting deployment setup. In-app updates are available below.",
        );
    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    // Expo also reads extra.eas.projectId from app.json when no environment override is set.
    if (Platform.OS === "android")
        await Notifications.setNotificationChannelAsync("debts", {
            name: "Debt updates",
            importance: Notifications.AndroidImportance.HIGH,
        });
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && askPermission)
        permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted)
        throw new Error(
            "Allow notifications in your device settings to enable push.",
        );
    const token = (await Notifications.getExpoPushTokenAsync({ projectId }))
        .data;
    const { body: saved } = await session.api.request<{ data: { id: string } }>(
        "/push/subscriptions",
        { method: "PUT", body: { kind: "expo", credentials: { token } } },
    );
    if (!saved) throw new Error("The device subscription was not saved.");
    await SecureStore.setItemAsync(subscriptionKey(userId), saved.data.id, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
}
