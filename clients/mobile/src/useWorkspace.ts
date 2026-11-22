import { notifyAvatar } from "./avatarEvents";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState as NativeAppState } from "react-native";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import { ApiError } from "@untangph/api-client";
import * as Crypto from "expo-crypto";
import type { AppState } from "../../shared/finance";
import { createEmptyState } from "../../shared/finance";
import { decodeWorkspace, encodeWorkspace } from "../../shared/workspace";
import { allPages, privateChanges, projectSharing } from "../../shared/sharing";
import type { ServerReminder } from "../../shared/reminders";
import type { AccountNotice, SharedDebt } from "../../shared/sharing";

interface Snapshot {
    state: AppState;
    revision: number;
    sharing: boolean;
}
function checked(
    body: {
        data: { state: unknown; revision: number; sharing_available?: boolean };
    } | null,
    empty: AppState,
): Snapshot {
    if (
        !body?.data ||
        !Number.isSafeInteger(body.data.revision) ||
        body.data.revision < 0 ||
        body.data.state === undefined
    )
        throw new Error(
            "The workspace response is incomplete. Refresh before making changes.",
        );
    return {
        state:
            body.data.state === null ? empty : decodeWorkspace(body.data.state),
        revision: body.data.revision,
        sharing: body.data.sharing_available === true,
    };
}

export function useWorkspace() {
    const { session, user } = useAuth();
    const empty = useRef(
        createEmptyState({
            name: user?.name,
            displayName: user?.public_display_name || user?.name,
            email: user?.email,
        }),
    );
    const current = useRef<Snapshot | null>(null);
    const [stored, setStored] = useState(empty.current);
    const [debts, setDebts] = useState<SharedDebt[]>([]);
    const [notices, setNotices] = useState<AccountNotice[]>([]);
    const [reminders, setReminders] = useState<ServerReminder[]>([]);
    const [ready, setReady] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [sharingAvailable, setSharingAvailable] = useState(false);
    const [conflict, setConflict] = useState(false);
    const conflicted = useRef(false);
    const locked = useRef(false);
    const generation = useRef(0);
    const alive = useRef(true);
    const retry = useRef<{ signature: string; key: string } | null>(null);

    const report = useCallback(
        async (failure: unknown) => {
            if (!alive.current) return;
            if (failure instanceof ApiError && failure.status === 401) {
                await session.clear(
                    "Your session has expired. Please sign in again.",
                );
                return;
            }
            if (failure instanceof ApiError && failure.status === 409) {
                conflicted.current = true;
                setConflict(true);
                setError(
                    "Your workspace changed on another device. Close this form and refresh to load the latest records before saving again.",
                );
            } else setError(describeError(failure));
        },
        [session],
    );

    const refresh = useCallback(
        async (manual = false) => {
            if (locked.current || (conflicted.current && !manual)) return;
            const run = ++generation.current;
            setLoading(true);
            try {
                const result = await session.api.request<{
                    data: {
                        state: unknown;
                        revision: number;
                        sharing_available?: boolean;
                    };
                }>("/workspace");
                const snapshot = checked(result.body, empty.current);
                let shared: SharedDebt[] = [],
                    feed: AccountNotice[] = [],
                    reminders: ServerReminder[] = [];
                if (snapshot.sharing) {
                    try {
                        [shared, reminders, feed] = await Promise.all([
                            allPages<SharedDebt>(session.api, "/debts"),
                            allPages<ServerReminder>(session.api, "/reminders"),
                            allPages<AccountNotice>(
                                session.api,
                                "/notifications",
                            ),
                        ]);
                    } catch (failure) {
                        if (
                            failure instanceof ApiError &&
                            failure.status === 401
                        )
                            throw failure;
                        // Publish only a complete snapshot, preserving transferred source protections.
                        throw new Error(
                            `${describeError(failure)} Shared balances could not refresh. Try again before changing records.`,
                        );
                    }
                }
                if (
                    !alive.current ||
                    run !== generation.current ||
                    locked.current
                )
                    return;
                current.current = snapshot;
                setStored(snapshot.state);
                if (user) notifyAvatar(user.id, snapshot.state.profile.avatar);
                setDebts(shared);
                setNotices(feed);
                setReminders(reminders);
                setSharingAvailable(snapshot.sharing);
                setReady(true);
                conflicted.current = false;
                setConflict(false);
                setError("");
            } catch (failure) {
                if (alive.current && run === generation.current)
                    await report(failure);
            } finally {
                if (alive.current && run === generation.current)
                    setLoading(false);
            }
        },
        [session, report, user?.id],
    );
    const reload = useCallback(() => refresh(true), [refresh]);

    useEffect(() => {
        alive.current = true;
        void refresh();
        const foreground = NativeAppState.addEventListener("change", (next) => {
            if (next === "active") void refresh();
        });
        const timer = setInterval(() => {
            if (NativeAppState.currentState === "active") void refresh();
        }, 30000);
        return () => {
            alive.current = false;
            generation.current++;
            clearInterval(timer);
            foreground.remove();
        };
    }, [refresh]);
    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(""), 4500);
        return () => clearTimeout(timer);
    }, [message]);

    async function save(next: AppState, notice = "Changes saved") {
        if (locked.current) return false;
        if (!current.current || conflicted.current) {
            setError("Refresh your workspace before saving changes.");
            return false;
        }
        locked.current = true;
        generation.current++;
        setLoading(false);
        setBusy(true);
        setError("");
        const previous = current.current;
        try {
            const response = await session.api.request<{
                data: { state: unknown; revision: number };
            }>("/workspace", {
                method: "PUT",
                body: {
                    revision: previous.revision,
                    state: encodeWorkspace(
                        privateChanges(next, previous.state, debts),
                    ),
                },
            });
            const snapshot = checked(response.body, empty.current);
            if (response.body?.data.state === null)
                throw new Error(
                    "The saved workspace was missing. Refresh to check your records.",
                );
            if (!alive.current) return false;
            current.current = { ...snapshot, sharing: previous.sharing };
            setStored(snapshot.state);
            if (user) notifyAvatar(user.id, snapshot.state.profile.avatar);
            setMessage(notice);
            return true;
        } catch (failure) {
            await report(failure);
            return false;
        } finally {
            locked.current = false;
            if (alive.current) setBusy(false);
        }
    }

    async function mutate(
        path: string,
        input: Record<string, unknown>,
        notice: string,
        clientId = false,
    ) {
        if (locked.current) return null;
        locked.current = true;
        generation.current++;
        setLoading(false);
        setBusy(true);
        setError("");
        const signature = JSON.stringify({ path, input });
        if (retry.current?.signature !== signature)
            retry.current = { signature, key: Crypto.randomUUID() };
        const key = retry.current.key;
        let successful = false;
        try {
            const { body } = await session.api.request<{ data: SharedDebt }>(
                path,
                {
                    method: "POST",
                    body: clientId ? { ...input, client_id: key } : input,
                    idempotencyKey: key,
                },
            );
            if (!body?.data?.id)
                throw new Error(
                    "The shared record response is incomplete. Retry to confirm the result safely.",
                );
            if (!alive.current) return null;
            if (body.data.creditor)
                setDebts((rows) => [
                    body.data,
                    ...rows.filter((d) => d.id !== body.data.id),
                ]);
            retry.current = null;
            setMessage(notice);
            successful = true;
            return body.data;
        } catch (failure) {
            await report(failure);
            return null;
        } finally {
            locked.current = false;
            if (alive.current) {
                setBusy(false);
                if (successful) void refresh();
            }
        }
    }

    async function readNotifications(ids: string[]) {
        try {
            const shared = ids
                .filter((id) => id.startsWith("account-"))
                .map((id) => id.slice(8));
            for (let i = 0; i < shared.length; i += 100) {
                const batch = shared.slice(i, i + 100);
                await session.api.request("/notifications/read", {
                    method: "POST",
                    body: { ids: batch },
                });
                setNotices((rows) =>
                    rows.map((n) =>
                        batch.includes(n.id)
                            ? { ...n, read_at: new Date().toISOString() }
                            : n,
                    ),
                );
            }
            if (ids.some((id) => !id.startsWith("account-"))) {
                const state = projectSharing(
                    stored,
                    debts,
                    notices,
                    user?.id ?? "",
                );
                await save(
                    {
                        ...state,
                        notifications: state.notifications.map((n) =>
                            ids.includes(n.id) ? { ...n, read: true } : n,
                        ),
                    },
                    "",
                );
            }
        } catch (failure) {
            await report(failure);
        }
    }
    return {
        state: projectSharing(
            stored,
            debts,
            notices,
            user?.id ?? "",
            reminders,
        ),
        debts,
        sourceRecords: stored.debts,
        ready,
        loading,
        busy,
        error,
        message,
        sharingAvailable,
        conflict,
        refresh: reload,
        save,
        mutate,
        readNotifications,
        setError,
        setMessage,
    };
}
export type Workspace = Omit<
    ReturnType<typeof useWorkspace>,
    "sourceRecords"
> & { sourceRecords?: AppState["debts"] };
