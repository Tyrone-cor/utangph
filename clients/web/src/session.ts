import { Session, parseStoredSession } from "@untangph/auth";
import type { SessionStorage } from "@untangph/auth";

export function createWebSession(baseUrl: string, fetchImpl?: typeof fetch) {
    const key = `utangph.session.v1:${baseUrl.replace(/\/+$/, "")}`;
    const storage: SessionStorage = {
        read: async () => {
            const value = window.sessionStorage.getItem(key);
            const saved = parseStoredSession(value);
            if (value !== null && !saved) window.sessionStorage.removeItem(key);
            return saved;
        },
        write: async (saved) => {
            window.sessionStorage.setItem(key, JSON.stringify(saved));
        },
        clear: async () => {
            window.sessionStorage.removeItem(key);
        },
    };

    return new Session(storage, baseUrl, fetchImpl);
}
