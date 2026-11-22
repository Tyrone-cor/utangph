import {
    createContext,
    useContext,
    useEffect,
    useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import type { Session } from "./index";

const SessionContext = createContext<Session | null>(null);

export function AuthProvider({
    session,
    children,
}: {
    session: Session;
    children: ReactNode;
}) {
    const state = useSyncExternalStore(
        session.subscribe,
        session.getSnapshot,
        session.getSnapshot,
    );
    useEffect(() => {
        if (state.pinStatus !== "unlocked" || !state.pinExpiresAt) return;
        const expiry = Date.parse(state.pinExpiresAt);
        let timeout: ReturnType<typeof setTimeout>;
        const check = () => {
            const remaining = expiry - Date.now();
            if (!Number.isFinite(remaining) || remaining <= 0) session.lock();
            else
                timeout = setTimeout(check, Math.min(remaining, 2_147_483_647));
        };
        check();
        return () => clearTimeout(timeout);
    }, [session, state.pinStatus, state.pinExpiresAt]);
    useEffect(() => {
        void session.restore();
    }, [session]);
    useEffect(() => {
        if (state.status !== "authenticated" || !state.expiresAt) return;
        const expiry = Date.parse(state.expiresAt);
        let timeout: ReturnType<typeof setTimeout>;
        const check = () => {
            const remaining = expiry - Date.now();
            if (remaining <= 0)
                void session.clear(
                    "Your session has expired. Please sign in again.",
                );
            else
                timeout = setTimeout(check, Math.min(remaining, 2_147_483_647));
        };
        check();
        return () => clearTimeout(timeout);
    }, [session, state.status, state.expiresAt]);
    return (
        <SessionContext.Provider value={session}>
            {children}
        </SessionContext.Provider>
    );
}

export function useAuth() {
    const session = useContext(SessionContext);
    if (!session) throw new Error("useAuth must be used inside AuthProvider.");
    const state = useSyncExternalStore(
        session.subscribe,
        session.getSnapshot,
        session.getSnapshot,
    );
    return { ...state, session };
}
