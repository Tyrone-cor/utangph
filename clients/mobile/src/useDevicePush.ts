import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { disableNativePush, registerNativePush } from "./devicePush";
import type { PushStatus } from "./devicePush";
import { errorMessage } from "./errors";

export function useDevicePush(userId: string) {
    const [state, setState] = useState<
        PushStatus | { status: "checking" | "error"; message: string }
    >({ status: "checking", message: "Checking device notifications…" });
    const [busy, setBusy] = useState(false);
    const active = useRef(false),
        alive = useRef(true);
    const run = useCallback(
        async (mode: "sync" | "enable" | "disable") => {
            if (active.current) return;
            active.current = true;
            setBusy(true);
            try {
                const next = await (mode === "disable"
                    ? disableNativePush(userId)
                    : registerNativePush(userId, mode === "enable"));
                if (alive.current) setState(next);
            } catch (error) {
                const message = errorMessage(error);
                if (alive.current)
                    setState({
                        status: "error",
                        message: /firebase|project.?id|fcm|expo go/i.test(
                            message,
                        )
                            ? "This app build needs push notification setup. Install the updated app, then try again."
                            : message,
                    });
            } finally {
                active.current = false;
                if (alive.current) setBusy(false);
            }
        },
        [userId],
    );
    useEffect(() => {
        alive.current = true;
        void run("sync");
        const foreground = AppState.addEventListener("change", (next) => {
            if (next === "active") void run("sync");
        });
        const token = Notifications.addPushTokenListener(() => {
            void run("sync");
        });
        return () => {
            alive.current = false;
            foreground.remove();
            token.remove();
        };
    }, [run]);
    return {
        ...state,
        busy,
        enable: () => run("enable"),
        disable: () => run("disable"),
        refresh: () => run("sync"),
    };
}
export type DevicePush = ReturnType<typeof useDevicePush>;
