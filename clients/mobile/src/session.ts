import * as SecureStore from "expo-secure-store";
import { Session, parseStoredSession } from "@untangph/auth";
import type { SessionStorage } from "@untangph/auth";

const key = "untangph.session.v1";
const options = {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const storage: SessionStorage = {
    async read() {
        const raw = await SecureStore.getItemAsync(key);
        const saved = parseStoredSession(raw);
        if (raw && !saved) await SecureStore.deleteItemAsync(key);
        return saved;
    },
    write: async (session) =>
        SecureStore.setItemAsync(key, JSON.stringify(session), options),
    clear: async () => SecureStore.deleteItemAsync(key),
};

export const session = new Session(
    storage,
    process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:8000/v1",
);
