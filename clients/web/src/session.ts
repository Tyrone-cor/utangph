import { Session, parseStoredSession } from "@untangph/auth";
import type { SessionStorage } from "@untangph/auth";

export function createWebSession(baseUrl: string, fetchImpl?: typeof fetch) {
    const key = `utangph.session.v1:${baseUrl.replace(/\/+$/, "")}`;
    const storage: SessionStorage = {
        read: async () => {
            const value =
                window.localStorage.getItem(key) ??
                window.sessionStorage.getItem(key);
            const saved = parseStoredSession(value);
            if (saved) window.localStorage.setItem(key, JSON.stringify(saved));
            else if (value !== null) window.localStorage.removeItem(key);
            window.sessionStorage.removeItem(key);
            return saved;
        },
        write: async (saved) => {
            window.localStorage.setItem(key, JSON.stringify(saved));
            window.sessionStorage.removeItem(key);
        },
        clear: async () => {
            window.localStorage.removeItem(key);
            window.sessionStorage.removeItem(key);
        },
    };

    return new Session(storage, baseUrl, fetchImpl);
}
