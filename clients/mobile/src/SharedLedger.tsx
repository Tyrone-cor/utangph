import { useCallback, useEffect, useRef, useState } from "react";
import {
    AppState,
    Linking,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { useAuth } from "@untangph/auth/react";
import { describeError } from "@untangph/auth";
import { session } from "./session";
import { Avatar } from "./Avatar";

interface Account {
    id: string;
    username: string;
    display_name: string;
    avatar: string | null;
    email_verified?: boolean;
}
interface Debt {
    id: string;
    creator_id: string;
    creditor: Account;
    debtor: Account;
    description: string;
    amount: number;
    outstanding: number;
    status: string;
    date: string;
    due_date: string | null;
    payments: {
        id: string;
        amount: number;
        method: string;
        date: string;
        status: string;
    }[];
}
interface Notice {
    id: string;
    debt_id: string;
    title: string;
    message: string;
    read_at: string | null;
}
const amount = (value: number) =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
    }).format(value / 100);
const day = () =>
    new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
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

async function registerNativePush(userId: string, askPermission: boolean) {
    const { body } = await session.api.request<{
        data: { expo_enabled: boolean };
    }>("/push/config");
    if (!body?.data.expo_enabled)
        throw new Error(
            "Mobile push is awaiting deployment setup. In-app updates are available below.",
        );
    const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    if (!projectId)
        throw new Error(
            "This build needs an EAS project ID and push credentials before enabling device notifications.",
        );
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

function Button({
    title,
    onPress,
    disabled = false,
}: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onPress}
            style={[styles.button, disabled && { opacity: 0.5 }]}
        >
            <Text style={styles.buttonText}>{title}</Text>
        </Pressable>
    );
}
function Identity({ account }: { account: Account }) {
    return (
        <View style={styles.identity}>
            <Avatar
                name={account.display_name}
                src={account.avatar}
                accountId={account.id}
            />
            <View>
                <Text style={styles.bold}>{account.display_name}</Text>
                <Text style={styles.small}>@{account.username}</Text>
            </View>
        </View>
    );
}

export function SharedLedger() {
    const { user } = useAuth();
    const [debts, setDebts] = useState<Debt[]>([]),
        [notices, setNotices] = useState<Notice[]>([]),
        [selected, setSelected] = useState<string | null>(null),
        [error, setError] = useState(""),
        [message, setMessage] = useState(""),
        [busy, setBusy] = useState(false);
    const [query, setQuery] = useState(""),
        [accounts, setAccounts] = useState<Account[]>([]),
        [counterparty, setCounterparty] = useState<Account | null>(null),
        [description, setDescription] = useState(""),
        [value, setValue] = useState(""),
        [direction, setDirection] = useState<"lent" | "borrowed">("lent"),
        [confirmed, setConfirmed] = useState(false),
        [termsReviewed, setTermsReviewed] = useState(false),
        [cancelDebtId, setCancelDebtId] = useState<string | null>(null),
        [payment, setPayment] = useState("");
    const retry = useRef<{ input: string; key: string } | null>(null);
    const pages = useCallback(async <T,>(path: string) => {
        const rows: T[] = [];
        let cursor = "";
        const seen = new Set<string>();
        do {
            const result = await session.api.request<T[]>(
                `${path}?per_page=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
            );
            if (!Array.isArray(result.body))
                throw new Error("The ledger response is incomplete.");
            rows.push(...result.body);
            const next = result.response.headers
                .get("Link")
                ?.split(",")
                .find((link) => /rel="?next"?/.test(link))
                ?.match(/<([^>]+)>/);
            cursor = next
                ? (new URL(next[1]).searchParams.get("cursor") ?? "")
                : "";
            if (cursor && seen.has(cursor))
                throw new Error("Unable to load the complete ledger.");
            seen.add(cursor);
        } while (cursor);
        return rows;
    }, []);
    const refresh = useCallback(async () => {
        try {
            const [records, feed] = await Promise.all([
                pages<Debt>("/debts"),
                pages<Notice>("/notifications"),
            ]);
            setDebts(records);
            setNotices(feed);
            setError("");
        } catch (failure) {
            setError(
                describeError(failure) +
                    " Try refreshing, or sign in again if your session predates account linking.",
            );
        }
    }, [pages]);
    useEffect(() => {
        void refresh();
        const timer = setInterval(() => {
            if (AppState.currentState === "active") void refresh();
        }, 30000);
        const foreground = AppState.addEventListener("change", (state) => {
            if (state === "active") void refresh();
        });
        return () => {
            clearInterval(timer);
            foreground.remove();
        };
    }, [refresh]);
    useEffect(() => {
        const open = (debtId: unknown) => {
            if (
                typeof debtId === "string" &&
                /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(debtId)
            ) {
                setSelected(debtId);
                void refresh();
            }
        };
        const response = Notifications.addNotificationResponseReceivedListener(
            (event) => open(event.notification.request.content.data?.debt_id),
        );
        void Notifications.getLastNotificationResponseAsync().then((event) => {
            if (event) open(event.notification.request.content.data?.debt_id);
        });
        const link = (url: string) => {
            const match = url.match(
                /(?:\/|^)utang\/linked-([0-9A-HJKMNP-TV-Z]{26})(?:[?#]|$)/i,
            );
            if (match) open(match[1]);
        };
        void Linking.getInitialURL().then((url) => {
            if (url) link(url);
        });
        const links = Linking.addEventListener("url", (event) =>
            link(event.url),
        );
        const tokens = Notifications.addPushTokenListener(() => {
            if (user)
                void registerNativePush(user.id, false).catch(() =>
                    setMessage(
                        "Device push needs attention. Enable it again in this screen.",
                    ),
                );
        });
        return () => {
            response.remove();
            links.remove();
            tokens.remove();
        };
    }, [refresh, user]);
    useEffect(() => {
        setAccounts([]);
        if (query.trim().replace(/^@/, "").length < 3 || counterparty) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            session.api
                .request<Account[]>(
                    `/users/search?q=${encodeURIComponent(query.trim())}`,
                    { signal: controller.signal },
                )
                .then(({ body }) => {
                    if (!controller.signal.aborted) setAccounts(body ?? []);
                })
                .catch((f) => {
                    if (!controller.signal.aborted) setError(describeError(f));
                });
        }, 350);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [query, counterparty]);
    useEffect(() => {
        setPayment("");
        setConfirmed(false);
        setTermsReviewed(false);
        setCancelDebtId(null);
    }, [selected]);
    async function run(task: () => Promise<unknown>, success: string) {
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await task();
            await refresh();
            setMessage(success);
        } catch (f) {
            setError(
                f instanceof Error && !("status" in f)
                    ? f.message
                    : describeError(f),
            );
        } finally {
            setBusy(false);
        }
    }
    async function write(
        path: string,
        input: Record<string, unknown>,
        clientId = false,
    ) {
        const json = JSON.stringify({ path, input });
        if (retry.current?.input !== json)
            retry.current = { input: json, key: Crypto.randomUUID() };
        const key = retry.current.key;
        await session.api.request(path, {
            method: "POST",
            body: clientId ? { ...input, client_id: key } : input,
            idempotencyKey: key,
        });
        retry.current = null;
    }
    function cents(text: string) {
        if (!/^\d+(?:\.\d{1,2})?$/.test(text.trim()))
            throw new Error(
                "Enter a positive amount with up to two decimal places.",
            );
        const [whole, fraction = ""] = text.trim().split(".");
        const value = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
        if (!Number.isSafeInteger(value) || value <= 0)
            throw new Error("Enter a positive amount.");
        return value;
    }
    const debt = debts.find((d) => d.id === selected),
        creditor = debt?.creditor.id === user?.id;
    return (
        <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.title}>
                Shared ledger
            </Text>
            <Text style={styles.small}>
                Signed in as @{user?.username}. Account-linked balances sync
                with the other person.
            </Text>
            <Button
                title="Refresh shared ledger"
                disabled={busy}
                onPress={() => void refresh()}
            />
            <View style={styles.totals}>
                <Text>
                    Owed to you:{" "}
                    {amount(
                        debts
                            .filter((d) => d.creditor.id === user?.id)
                            .reduce((sum, d) => sum + d.outstanding, 0),
                    )}
                </Text>
                <Text>
                    You owe:{" "}
                    {amount(
                        debts
                            .filter((d) => d.debtor.id === user?.id)
                            .reduce((sum, d) => sum + d.outstanding, 0),
                    )}
                </Text>
            </View>
            <Button
                title="Enable device push notifications"
                disabled={busy}
                onPress={() =>
                    void run(
                        () => registerNativePush(user!.id, true),
                        "Device push enabled.",
                    )
                }
            />
            <Button
                title="Disable device push"
                disabled={busy}
                onPress={() =>
                    void run(
                        () => disableNativePush(user!.id),
                        "Device push disabled.",
                    )
                }
            />
            <Text style={styles.heading}>In-app notifications</Text>
            {!notices.length && <Text>No notifications yet.</Text>}
            {notices.map((n) => (
                <Pressable
                    key={n.id}
                    style={styles.row}
                    onPress={() => {
                        setSelected(n.debt_id);
                        void run(
                            () =>
                                session.api.request("/notifications/read", {
                                    method: "POST",
                                    body: { ids: [n.id] },
                                }),
                            "Notification opened.",
                        );
                    }}
                >
                    <Text style={styles.bold}>
                        {n.read_at ? "" : "● "}
                        {n.title}
                    </Text>
                    <Text>{n.message}</Text>
                </Pressable>
            ))}
            <Text style={styles.heading}>Your debts and proposals</Text>
            {!debts.length && <Text>No shared debts yet.</Text>}
            {debts.map((d) => (
                <Button
                    key={d.id}
                    title={`${d.description} · ${d.status} · ${amount(d.status === "pending" ? d.amount : d.outstanding)}`}
                    onPress={() => setSelected(d.id)}
                />
            ))}
            {selected && !debt && (
                <Text style={styles.small}>
                    This debt is unavailable to this signed-in account. Refresh
                    or check the intended account.
                </Text>
            )}
            {debt && (
                <View style={styles.detail}>
                    <Text style={styles.heading}>{debt.description}</Text>
                    <Text>Creditor</Text>
                    <Identity account={debt.creditor} />
                    <Text>Debtor</Text>
                    <Identity account={debt.debtor} />
                    <Text style={styles.heading}>
                        {debt.status === "pending" ? "Proposed" : "Outstanding"}
                        :{" "}
                        {amount(
                            debt.status === "pending"
                                ? debt.amount
                                : debt.outstanding,
                        )}
                    </Text>
                    <Text>
                        {debt.status} · {debt.date} · Due{" "}
                        {debt.due_date ?? "unspecified"}
                    </Text>
                    {debt.status === "pending" &&
                        debt.creator_id !== user?.id && (
                            <>
                                <Button
                                    title={
                                        termsReviewed
                                            ? "✓ Terms and identity reviewed"
                                            : "Review and agree to these terms"
                                    }
                                    onPress={() =>
                                        setTermsReviewed(!termsReviewed)
                                    }
                                />
                                <Button
                                    title="Accept debt"
                                    disabled={busy || !termsReviewed}
                                    onPress={() =>
                                        void run(
                                            () =>
                                                write(
                                                    `/debts/${debt.id}/response`,
                                                    { action: "accept" },
                                                ),
                                            "Debt acknowledged in both ledgers.",
                                        )
                                    }
                                />
                                <Button
                                    title="Decline proposal"
                                    disabled={busy}
                                    onPress={() =>
                                        void run(
                                            () =>
                                                write(
                                                    `/debts/${debt.id}/response`,
                                                    { action: "reject" },
                                                ),
                                            "Proposal declined.",
                                        )
                                    }
                                />
                            </>
                        )}
                    {((debt.status === "pending" &&
                        debt.creator_id === user?.id) ||
                        (debt.status === "acknowledged" && creditor)) && (
                        <Button
                            title="Cancel debt (confirm on next tap)"
                            disabled={busy}
                            onPress={() => {
                                if (cancelDebtId !== debt.id) {
                                    setCancelDebtId(debt.id);
                                    setMessage(
                                        "Tap Cancel debt again to confirm cancellation.",
                                    );
                                    return;
                                }
                                void run(
                                    () =>
                                        write(`/debts/${debt.id}/response`, {
                                            action: "cancel",
                                        }),
                                    "Debt cancelled.",
                                );
                            }}
                        />
                    )}
                    {debt.status === "acknowledged" && debt.outstanding > 0 && (
                        <>
                            <TextInput
                                accessibilityLabel="Payment amount in pesos"
                                placeholder="Payment amount (₱)"
                                keyboardType="decimal-pad"
                                value={payment}
                                onChangeText={setPayment}
                                style={styles.input}
                            />
                            <Button
                                title={
                                    creditor
                                        ? "Record cash received today"
                                        : "Submit cash payment for review"
                                }
                                disabled={busy || !payment}
                                onPress={() =>
                                    void run(
                                        () =>
                                            write(
                                                `/debts/${debt.id}/payments`,
                                                {
                                                    amount: cents(payment),
                                                    method: "Cash",
                                                    date: day(),
                                                },
                                                true,
                                            ),
                                        creditor
                                            ? "Received payment recorded."
                                            : "Payment submitted for creditor review.",
                                    )
                                }
                            />
                            {creditor && (
                                <Button
                                    title={`Remind @${debt.debtor.username}`}
                                    disabled={busy}
                                    onPress={() =>
                                        void run(
                                            () =>
                                                write(
                                                    `/debts/${debt.id}/reminders`,
                                                    {},
                                                ),
                                            "Reminder saved to the debtor feed. Permitted device push is queued.",
                                        )
                                    }
                                />
                            )}
                        </>
                    )}
                    {debt.payments.map((p) => (
                        <View key={p.id} style={styles.row}>
                            <Text>
                                {amount(p.amount)} · {p.method} · {p.status}
                            </Text>
                            {p.status === "submitted" && creditor && (
                                <>
                                    <Button
                                        title="Confirm receipt"
                                        disabled={busy}
                                        onPress={() =>
                                            void run(
                                                () =>
                                                    write(
                                                        `/debts/${debt.id}/payments/${p.id}/review`,
                                                        { action: "confirm" },
                                                    ),
                                                "Payment confirmed.",
                                            )
                                        }
                                    />
                                    <Button
                                        title="Dispute payment"
                                        disabled={busy}
                                        onPress={() =>
                                            void run(
                                                () =>
                                                    write(
                                                        `/debts/${debt.id}/payments/${p.id}/review`,
                                                        { action: "dispute" },
                                                    ),
                                                "Payment disputed.",
                                            )
                                        }
                                    />
                                </>
                            )}
                        </View>
                    ))}
                    <Button
                        title="Close debt details"
                        onPress={() => setSelected(null)}
                    />
                </View>
            )}
            <Text style={styles.heading}>Propose a shared debt</Text>
            <TextInput
                accessibilityLabel="Find a registered account"
                style={styles.input}
                placeholder="Name, @username or exact email"
                value={query}
                onChangeText={(text) => {
                    setQuery(text);
                    setCounterparty(null);
                    setConfirmed(false);
                }}
                autoCapitalize="none"
            />
            <Text style={styles.small}>
                Search by at least 3 name or username characters, or an exact
                verified email. Your own account is excluded. Both accounts must
                verify email before linking a debt.
            </Text>
            {accounts.map((account) => (
                <Pressable
                    key={account.id}
                    style={styles.row}
                    accessibilityRole="button"
                    accessibilityState={{
                        disabled: account.email_verified !== true,
                    }}
                    disabled={account.email_verified !== true}
                    onPress={() => {
                        setCounterparty(account);
                        setAccounts([]);
                        setConfirmed(false);
                    }}
                >
                    <Identity account={account} />
                    <Text>
                        {account.email_verified === true
                            ? "Select account"
                            : "Email verification needed"}
                    </Text>
                </Pressable>
            ))}
            {counterparty && (
                <>
                    <Identity account={counterparty} />
                    <TextInput
                        accessibilityLabel="Debt description"
                        placeholder="What was it for?"
                        value={description}
                        onChangeText={setDescription}
                        maxLength={500}
                        style={styles.input}
                    />
                    <TextInput
                        accessibilityLabel="Debt amount in pesos"
                        placeholder="Amount (₱)"
                        keyboardType="decimal-pad"
                        value={value}
                        onChangeText={setValue}
                        style={styles.input}
                    />
                    <Button
                        title={
                            direction === "lent"
                                ? "I lent money · tap to switch"
                                : "I borrowed money · tap to switch"
                        }
                        onPress={() =>
                            setDirection(
                                direction === "lent" ? "borrowed" : "lent",
                            )
                        }
                    />
                    <Button
                        title={
                            confirmed
                                ? "✓ Intended account confirmed"
                                : "Confirm this is the intended account"
                        }
                        onPress={() => setConfirmed(!confirmed)}
                    />
                    <Button
                        title="Send proposal for acknowledgement"
                        disabled={
                            busy ||
                            !confirmed ||
                            !description.trim() ||
                            !value ||
                            !user?.email_verified_at ||
                            counterparty.email_verified !== true
                        }
                        onPress={() =>
                            void run(async () => {
                                await write(
                                    "/debts",
                                    {
                                        counterparty_id: counterparty.id,
                                        description: description.trim(),
                                        amount: cents(value),
                                        direction,
                                        date: day(),
                                    },
                                    true,
                                );
                                setCounterparty(null);
                                setQuery("");
                                setDescription("");
                                setValue("");
                                setConfirmed(false);
                            }, "Proposal sent. Balances stay unchanged until accepted.")
                        }
                    />
                </>
            )}
            <Text style={styles.small}>
                Manual contacts and secure invitations remain available in the
                web workspace. Private records never send recipient
                notifications.
            </Text>
            {message && (
                <Text accessibilityRole="alert" style={styles.notice}>
                    {message}
                </Text>
            )}
            {error && (
                <Text accessibilityRole="alert" style={styles.error}>
                    {error}
                </Text>
            )}
        </View>
    );
}
const styles = StyleSheet.create({
    section: { gap: 12, marginVertical: 24 },
    title: { fontSize: 24, fontWeight: "700", color: "#25391e" },
    heading: { fontSize: 17, fontWeight: "600", marginTop: 16 },
    small: { fontSize: 13, color: "#64705d", lineHeight: 20 },
    bold: { fontWeight: "600", color: "#25391e" },
    button: {
        backgroundColor: "#eef2e6",
        borderRadius: 12,
        padding: 14,
        marginVertical: 3,
    },
    buttonText: { color: "#314729", fontWeight: "600" },
    row: {
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: "#e4e8df",
        gap: 6,
    },
    identity: {
        flexDirection: "row",
        gap: 10,
        alignItems: "center",
        marginVertical: 8,
    },
    totals: {
        padding: 16,
        backgroundColor: "#f5f7ef",
        borderRadius: 12,
        gap: 8,
    },
    detail: {
        padding: 16,
        borderWidth: 1,
        borderColor: "#d9e1cc",
        borderRadius: 16,
        gap: 10,
    },
    input: {
        borderWidth: 1,
        borderColor: "#d9e1cc",
        borderRadius: 12,
        padding: 14,
        color: "#25391e",
    },
    notice: { padding: 12, backgroundColor: "#edf3e3", color: "#314729" },
    error: { padding: 12, backgroundColor: "#fff0ed", color: "#984334" },
});
