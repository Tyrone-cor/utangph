import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "@untangph/auth/react";
import { describeError } from "@untangph/auth";
import type { ApiClient } from "@untangph/api-client";
import type { AppState, Attachment, Debt, Reminder } from "./finance";
import { formatMoney as money, formatDate, parseMoney, today } from "./finance";
import {
    DebtDetail,
    DebtForm,
    AttachmentInput,
    ReminderForm,
} from "./Workflows";
import type { WorkflowProps } from "./Workflows";
import { useProfilePhoto } from "./profilePhoto";
import { Avatar } from "./Avatar";

export interface Account {
    id: string;
    username: string;
    display_name: string;
    avatar: string | null;
    email_verified?: boolean;
}
export interface SharedDebt {
    id: string;
    creator_id: string;
    creditor: Account;
    debtor: Account;
    description: string;
    amount: number;
    outstanding: number;
    status: "pending" | "acknowledged" | "rejected" | "cancelled";
    date: string;
    due_date: string | null;
    acknowledged_at: string | null;
    source_record_id: string | null;
    source_linked_at: string | null;
    payments: {
        id: string;
        amount: number;
        method: string;
        date: string;
        status: "submitted" | "confirmed" | "disputed";
        reference: string | null;
        attachment: Attachment | null;
        submitted_by: string;
        reviewed_by: string | null;
        reviewed_at: string | null;
    }[];
    created_at: string;
    updated_at: string;
}
export interface AccountNotice {
    id: string;
    debt_id: string;
    sender_id: string;
    kind: string;
    title: string;
    message: string;
    sender_name: string;
    outstanding: number;
    description: string;
    url: string;
    read_at: string | null;
    created_at: string;
}

// Cursor links are never fetched as arbitrary URLs; only their opaque cursor is reused locally.
export async function allPages<T>(
    api: ApiClient,
    path: string,
    signal?: AbortSignal,
): Promise<T[]> {
    const rows: T[] = [];
    let cursor = "";
    const seen = new Set<string>();
    do {
        const result = await api.request<T[]>(
            `${path}?per_page=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
            { signal },
        );
        if (!Array.isArray(result.body))
            throw new Error("The shared ledger response is incomplete.");
        rows.push(...result.body);
        const next = result.response.headers
            .get("Link")
            ?.split(",")
            .find((link) => /rel="?next"?/.test(link))
            ?.match(/<([^>]+)>/);
        cursor = next
            ? (new URL(next[1], window.location.origin).searchParams.get(
                  "cursor",
              ) ?? "")
            : "";
        if (cursor && seen.has(cursor))
            throw new Error("The ledger pagination could not be completed.");
        seen.add(cursor);
    } while (cursor);
    return rows;
}

export function projectSharing(
    privateState: AppState,
    debts: SharedDebt[],
    notices: AccountNotice[],
    userId: string,
): AppState {
    const transferred = new Set(
        debts.filter((d) => d.source_linked_at).map((d) => d.source_record_id),
    );
    const projected: Debt[] = debts.map((d) => {
        const source = d.source_record_id
            ? privateState.debts.find(
                  (record) => record.id === d.source_record_id,
              )
            : undefined;
        const other = d.creditor.id === userId ? d.debtor : d.creditor;
        return {
            id: `linked-${d.id}`,
            groupId: source?.groupId,
            billId: source?.billId,
            person: `${other.display_name} (@${other.username})`,
            description: d.description,
            amount: d.amount,
            direction: d.creditor.id === userId ? "lent" : "borrowed",
            date: d.date,
            dueDate: d.due_date ?? undefined,
            avatar: other.avatar ?? undefined,
            status: d.status === "rejected" ? "cancelled" : d.status,
            payments: d.payments.map((p) => ({
                ...p,
                reference: p.reference ?? undefined,
                attachment: p.attachment ?? undefined,
            })),
            shared: { id: d.id, outstanding: d.outstanding },
        };
    });
    return {
        ...privateState,
        debts: [
            ...projected,
            ...privateState.debts.filter((d) => !transferred.has(d.id)),
        ],
        notifications: [
            ...notices.map((n) => ({
                id: `account-${n.id}`,
                title: n.title,
                message: n.message,
                context:
                    n.kind === "reminder"
                        ? `${n.sender_name} · ${money(n.outstanding)} outstanding · ${n.description}`
                        : undefined,
                date: n.created_at,
                read: !!n.read_at,
                type: "debt" as const,
                debtId: `linked-${n.debt_id}`,
            })),
            ...privateState.notifications,
        ].sort((a, b) => b.date.localeCompare(a.date)),
    };
}

// Never persist server projections to the private document, or delete the original transferred history.
export function privateChanges(
    next: AppState,
    stored: AppState,
    debts: SharedDebt[],
): AppState {
    const protectedSources = new Set(
        debts
            .filter((d) => d.source_linked_at || d.status === "pending")
            .map((d) => d.source_record_id),
    );
    return {
        ...next,
        debts: [
            ...next.debts.filter(
                (d) => !d.shared && !protectedSources.has(d.id),
            ),
            ...stored.debts.filter((d) => protectedSources.has(d.id)),
        ],
        notifications: next.notifications.filter(
            (n) => !n.id.startsWith("account-"),
        ),
    };
}

export function useSharing(enabled: boolean) {
    const { session, user } = useAuth();
    const [debts, setDebts] = useState<SharedDebt[]>([]),
        [notices, setNotices] = useState<AccountNotice[]>([]),
        [error, setError] = useState(""),
        [loading, setLoading] = useState(enabled),
        [initialized, setInitialized] = useState(false);
    const generation = useRef(0);
    const refresh = useCallback(
        async (signal?: AbortSignal) => {
            if (!enabled) return;
            const current = ++generation.current;
            try {
                const [records, notifications] = await Promise.all([
                    allPages<SharedDebt>(session.api, "/debts", signal),
                    allPages<AccountNotice>(
                        session.api,
                        "/notifications",
                        signal,
                    ),
                ]);
                if (current !== generation.current || signal?.aborted) return;
                setDebts(records);
                setNotices(notifications);
                setError("");
            } catch (failure) {
                if (!signal?.aborted && current === generation.current)
                    setError(
                        describeError(failure) +
                            " Refresh the shared ledger; if your session predates account linking, sign in again.",
                    );
            } finally {
                if (!signal?.aborted && current === generation.current) {
                    setLoading(false);
                    setInitialized(true);
                }
            }
        },
        [enabled, session],
    );
    useEffect(() => {
        if (!enabled) {
            setInitialized(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        void refresh(controller.signal);
        const poll = () => {
            if (document.visibilityState === "visible")
                void refresh(controller.signal);
        };
        const timer = setInterval(poll, 30000);
        window.addEventListener("focus", poll);
        return () => {
            generation.current++;
            controller.abort();
            clearInterval(timer);
            window.removeEventListener("focus", poll);
        };
    }, [enabled, refresh]);
    async function mutate(
        path: string,
        body: unknown,
        key: string = crypto.randomUUID(),
    ) {
        const result = await session.api.request<{ data: SharedDebt }>(path, {
            method: "POST",
            body,
            idempotencyKey: key,
        });
        if (result.body?.data?.creditor)
            setDebts((current) => [
                result.body!.data,
                ...current.filter((d) => d.id !== result.body!.data.id),
            ]);
        await refresh();
        return result.body?.data;
    }
    async function read(ids: string[]) {
        if (!ids.length) return;
        for (let offset = 0; offset < ids.length; offset += 100) {
            const batch = ids.slice(offset, offset + 100);
            await session.api.request("/notifications/read", {
                method: "POST",
                body: { ids: batch },
                idempotencyKey: crypto.randomUUID(),
            });
            setNotices((current) =>
                current.map((n) =>
                    batch.includes(n.id)
                        ? { ...n, read_at: new Date().toISOString() }
                        : n,
                ),
            );
        }
    }
    return {
        debts,
        notices,
        error,
        loading: enabled && (loading || !initialized),
        refresh,
        mutate,
        read,
        api: session.api,
        userId: user?.id ?? "",
    };
}
export type Sharing = ReturnType<typeof useSharing>;

export async function deliverAccountReminder(
    sharing: Sharing,
    reminder: Reminder,
): Promise<Reminder> {
    const account = reminder.account;
    if (!account)
        throw new Error("Select a registered account for this reminder.");
    const debt = sharing.debts.find((item) => item.id === account.sharedDebtId);
    if (
        !debt ||
        debt.creditor.id !== sharing.userId ||
        debt.debtor.id !== account.recipientId ||
        debt.status !== "acknowledged" ||
        debt.outstanding <= 0
    )
        throw new Error(
            "This reminder needs an accepted shared debt with an outstanding balance for the selected account. Refresh your shared debts before trying again.",
        );
    const { body } = await sharing.api.request<{ data: AccountNotice }>(
        "/debts/" + account.sharedDebtId + "/reminders",
        {
            method: "POST",
            body: {
                message: reminder.message,
                client_id: account.requestId,
                recipient_id: account.recipientId,
            },
            idempotencyKey: account.requestId,
        },
    );
    const notice = body?.data;
    if (
        !notice?.id ||
        notice.kind !== "reminder" ||
        notice.debt_id !== account.sharedDebtId ||
        notice.sender_id !== sharing.userId
    )
        throw new Error(
            "The reminder response could not be confirmed. Your draft is kept; retry safely.",
        );
    await sharing.refresh();
    return {
        ...reminder,
        status: "sent",
        sentAt: notice.created_at,
        message: notice.message,
        account: { ...account, notificationId: notice.id },
    };
}

export function UnifiedReminderForm({
    sharing,
    ...props
}: WorkflowProps & { sharing: Sharing; debt?: Debt }) {
    const { user } = useAuth();
    const initial = sharing.debts.find(
        (debt) => debt.id === props.debt?.shared?.id,
    );
    const [selected, setSelected] = useState<Account | null>(
        initial ? { ...initial.debtor, email_verified: true } : null,
    );
    const eligible = new Set(
        sharing.debts
            .filter(
                (debt) =>
                    debt.creditor.id === sharing.userId &&
                    debt.debtor.id === selected?.id &&
                    debt.status === "acknowledged" &&
                    debt.outstanding > 0,
            )
            .map((debt) => debt.id),
    );
    return (
        <ReminderForm
            {...props}
            accountDelivery={{
                picker: (
                    <AccountPicker
                        api={sharing.api}
                        selected={selected}
                        onSelect={setSelected}
                        label="Find a reminder recipient"
                        hint="Search by name, @username or exact verified email. Select the verified account, then choose an accepted shared debt where they owe you money."
                    />
                ),
                recipient: selected
                    ? {
                          id: selected.id,
                          username: selected.username,
                          name: selected.display_name,
                      }
                    : null,
                debts: props.state.debts.filter(
                    (debt) => debt.shared && eligible.has(debt.shared.id),
                ),
                verified: Boolean(user?.email_verified_at),
                initialDebtId: initial ? "linked-" + initial.id : undefined,
            }}
        />
    );
}

function Label({ title, children }: { title: string; children: ReactNode }) {
    return (
        <label className="field-label">
            <span>{title}</span>
            {children}
        </label>
    );
}
export function AccountIdentity({ account }: { account: Account }) {
    return (
        <span className="account-identity">
            <Avatar
                name={account.display_name}
                src={account.avatar}
                accountId={account.id}
                className="account-initial"
            />
            <span>
                <b>{account.display_name}</b>
                <small>@{account.username}</small>
            </span>
        </span>
    );
}
export function AccountPicker({
    api,
    selected,
    onSelect,
    label = "Find a registered account",
    hint,
}: {
    api: ApiClient;
    selected: Account | null;
    onSelect: (account: Account | null) => void;
    label?: string;
    hint?: string;
}) {
    const [query, setQuery] = useState(""),
        [accounts, setAccounts] = useState<Account[]>([]),
        [error, setError] = useState(""),
        [searching, setSearching] = useState(false),
        [completedQuery, setCompletedQuery] = useState("");
    useEffect(() => {
        setAccounts([]);
        setError("");
        setSearching(false);
        setCompletedQuery("");
        if (query.trim().replace(/^@/, "").length < 3 || selected) return;
        const controller = new AbortController();
        setSearching(true);
        const timer = setTimeout(() => {
            api.request<Account[]>(
                `/users/search?q=${encodeURIComponent(query.trim())}`,
                { signal: controller.signal },
            )
                .then(({ body }) => {
                    if (!controller.signal.aborted) {
                        setAccounts(body ?? []);
                        setCompletedQuery(query);
                    }
                })
                .catch((f) => {
                    if (!controller.signal.aborted) setError(describeError(f));
                })
                .finally(() => {
                    if (!controller.signal.aborted) setSearching(false);
                });
        }, 300);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [api, query, selected]);
    return (
        <div className="account-picker">
            <Label title={label}>
                <input
                    className="field"
                    placeholder="Name, @username or exact email"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        onSelect(null);
                    }}
                    autoComplete="off"
                />
            </Label>
            <small>
                {hint ??
                    "Type at least 3 name or username characters, or the full verified email. Your own account is excluded. Both accounts must verify their email before linking a debt."}
            </small>
            {selected ? (
                <div className="selected-account">
                    <AccountIdentity account={selected} />
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => onSelect(null)}
                    >
                        Change account
                    </button>
                </div>
            ) : (
                <div className="account-results" aria-live="polite">
                    {searching ? (
                        <p>Finding accounts…</p>
                    ) : (
                        accounts.map((account) => (
                            <button
                                type="button"
                                className="account-result"
                                key={account.id}
                                disabled={account.email_verified !== true}
                                onClick={() => onSelect(account)}
                            >
                                <AccountIdentity account={account} />
                                <span>
                                    {account.email_verified === true
                                        ? "Select"
                                        : "Email verification needed"}
                                </span>
                            </button>
                        ))
                    )}
                    {!searching &&
                        !error &&
                        completedQuery === query &&
                        query.trim().replace(/^@/, "").length >= 3 &&
                        !accounts.length && (
                            <p>
                                No matching account. Check the name or username,
                                or use a manual contact.
                            </p>
                        )}
                </div>
            )}
            {error && (
                <p className="notice error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

export function AccountDebtForm({
    sharing,
    source,
    ...props
}: WorkflowProps & { sharing: Sharing; source?: Debt }) {
    const { user } = useAuth();
    const [manual, setManual] = useState(false),
        [selected, setSelected] = useState<Account | null>(null),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false),
        [confirmed, setConfirmed] = useState(false);
    const retry = useRef<{ input: string; key: string } | null>(null);
    async function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (
            !selected ||
            !confirmed ||
            busy ||
            !user?.email_verified_at ||
            selected.email_verified !== true
        )
            return;
        try {
            setError("");
            setBusy(true);
            const data = new FormData(e.currentTarget);
            const input = {
                counterparty_id: selected.id,
                source_record_id: source?.id,
                description:
                    source?.description ??
                    String(data.get("description") ?? "").trim(),
                amount:
                    source?.amount ??
                    parseMoney(String(data.get("amount") ?? "")),
                direction: source?.direction ?? String(data.get("direction")),
                date: source?.date ?? String(data.get("date")),
                due_date:
                    source?.dueDate ??
                    (String(data.get("due_date") ?? "") || null),
            };
            if (input.amount <= 0) throw new Error("Enter a positive amount.");
            const json = JSON.stringify(input);
            if (retry.current?.input !== json)
                retry.current = { input: json, key: crypto.randomUUID() };
            await sharing.mutate(
                "/debts",
                { ...input, client_id: retry.current.key },
                retry.current.key,
            );
            retry.current = null;
            props.onClose();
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
    if (manual && !source)
        return (
            <>
                <div className="info-note">
                    Manual / unregistered contact · private to your account.
                    Recipient notifications are disabled until an account
                    explicitly accepts a link.
                </div>
                <button
                    type="button"
                    className="text-button"
                    onClick={() => setManual(false)}
                >
                    Find a registered account instead
                </button>
                <DebtForm {...props} />
            </>
        );
    return (
        <>
            <div className="modal-heading">
                <h2>
                    {source
                        ? "Link this manual record"
                        : "A shared record. Clear on both sides."}
                </h2>
                <p>
                    {source
                        ? "Only the remaining balance will be proposed. Earlier history and private notes stay with you."
                        : "Choose the actual account, then send a proposal for their acknowledgement."}
                </p>
            </div>
            <form onSubmit={(e) => void submit(e)}>
                <AccountPicker
                    api={sharing.api}
                    selected={selected}
                    onSelect={(account) => {
                        setSelected(account);
                        setConfirmed(false);
                    }}
                />
                {!user?.email_verified_at && (
                    <p className="notice">
                        <span>
                            Verify your email before sending a debt proposal.
                            Open <Link to="/settings">Account settings</Link> to
                            resend the verification email or refresh your
                            verification status.
                        </span>
                    </p>
                )}
                {source ? (
                    <div className="info-note">
                        {source.description} ·{" "}
                        {money(
                            source.amount -
                                source.payments
                                    .filter((p) => p.status === "confirmed")
                                    .reduce((sum, p) => sum + p.amount, 0),
                        )}{" "}
                        remaining
                    </div>
                ) : (
                    <div className="form-grid">
                        <Label title="Direction">
                            <select name="direction" className="field">
                                <option value="lent">I lent money</option>
                                <option value="borrowed">
                                    I borrowed money
                                </option>
                            </select>
                        </Label>
                        <Label title="Amount (₱)">
                            <input
                                className="field"
                                name="amount"
                                inputMode="decimal"
                                required
                            />
                        </Label>
                        <Label title="What was it for?">
                            <input
                                className="field"
                                name="description"
                                maxLength={500}
                                required
                            />
                        </Label>
                        <Label title="Transaction date">
                            <input
                                className="field"
                                name="date"
                                type="date"
                                defaultValue={today()}
                                max={today()}
                                required
                            />
                        </Label>
                        <Label title="Due date (optional)">
                            <input
                                className="field"
                                name="due_date"
                                type="date"
                            />
                        </Label>
                    </div>
                )}
                {selected && (
                    <label className="checkbox-label">
                        <input
                            type="checkbox"
                            checked={confirmed}
                            onChange={(e) => setConfirmed(e.target.checked)}
                        />
                        I confirm @{selected.username} is the intended person
                        and agree to share these terms.
                    </label>
                )}
                <p className="info-note">
                    Pending proposals do not affect either account balance. The
                    other person must accept before payments or reminders are
                    enabled.
                </p>
                {error && (
                    <p className="notice error" role="alert">
                        {error}
                    </p>
                )}
                <div className="form-actions">
                    <button
                        type="button"
                        className="button secondary"
                        onClick={props.onClose}
                    >
                        Cancel
                    </button>
                    <button
                        className="button primary"
                        disabled={
                            busy ||
                            !selected ||
                            !confirmed ||
                            !user?.email_verified_at ||
                            selected.email_verified !== true
                        }
                    >
                        {busy ? "Sending…" : "Send debt proposal"}
                    </button>
                </div>
                {!source && (
                    <button
                        className="text-button manual-contact"
                        type="button"
                        onClick={() => setManual(true)}
                    >
                        No account? Use a manual / unregistered contact
                    </button>
                )}
            </form>
        </>
    );
}

export function LinkedDebtDetail({
    debt,
    sharing,
    sourceHistory,
    onRemind,
}: {
    debt: SharedDebt;
    sharing: Sharing;
    sourceHistory?: Debt;
    onRemind?: () => void;
}) {
    const creditor = debt.creditor.id === sharing.userId,
        creator = debt.creator_id === sharing.userId;
    const [busy, setBusy] = useState(false),
        [error, setError] = useState(""),
        [notice, setNotice] = useState(""),
        [confirm, setConfirm] = useState(""),
        [attachment, setAttachment] = useState<Attachment>();
    const retry = useRef<{ input: string; key: string } | null>(null);
    useEffect(() => {
        setConfirm("");
        setError("");
        setNotice("");
        setAttachment(undefined);
        retry.current = null;
    }, [debt.id]);
    async function action(path: string, body: unknown, key?: string) {
        if (busy) return false;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            await sharing.mutate(`/debts/${debt.id}${path}`, body, key);
            setNotice(
                path === "/reminders"
                    ? "Reminder delivered to the debtor’s in-app feed. Enabled device push is queued. Repeated reminders within an hour are combined."
                    : "Shared ledger updated.",
            );
            setConfirm("");
            return true;
        } catch (f) {
            setError(describeError(f));
            return false;
        } finally {
            setBusy(false);
        }
    }
    async function payment(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const form = e.currentTarget;
        try {
            const fields = new FormData(form);
            const input = {
                amount: parseMoney(String(fields.get("amount"))),
                method: String(fields.get("method")),
                date: String(fields.get("date")),
                reference: String(fields.get("reference") ?? "").trim() || null,
                attachment,
            };
            if (input.amount <= 0) throw new Error("Enter a positive amount.");
            const json = JSON.stringify(input);
            if (retry.current?.input !== json)
                retry.current = { input: json, key: crypto.randomUUID() };
            const saved = await action(
                "/payments",
                { ...input, client_id: retry.current.key },
                retry.current.key,
            );
            if (saved) {
                retry.current = null;
                setAttachment(undefined);
                form.reset();
            }
        } catch (f) {
            setError(f instanceof Error ? f.message : describeError(f));
        }
    }
    const available =
        debt.outstanding -
        debt.payments
            .filter((p) => p.status === "submitted")
            .reduce((sum, p) => sum + p.amount, 0);
    return (
        <div className="linked-detail">
            <div className="modal-heading">
                <span className="eyebrow">ACCOUNT-LINKED UTANG</span>
                <h2>{debt.description}</h2>
                <p>
                    {debt.status === "pending"
                        ? "Awaiting counterparty acknowledgement"
                        : debt.status}
                </p>
            </div>
            <div className="shared-parties">
                <div>
                    <small>Creditor</small>
                    <AccountIdentity account={debt.creditor} />
                </div>
                <div>
                    <small>Debtor</small>
                    <AccountIdentity account={debt.debtor} />
                </div>
            </div>
            <div className="payment-outstanding">
                <span>
                    {debt.status === "pending"
                        ? "Proposed amount · not in your balance"
                        : "Outstanding balance"}
                </span>
                <strong>
                    {money(
                        debt.status === "pending"
                            ? debt.amount
                            : debt.outstanding,
                    )}
                </strong>
                <small>
                    {formatDate(debt.date)} · Due{" "}
                    {formatDate(debt.due_date ?? undefined)}
                </small>
            </div>
            {debt.status === "pending" && !creator && (
                <>
                    <p>
                        Review the identities and terms. Accepting adds this
                        debt to both ledgers.
                    </p>
                    <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => setConfirm("accept")}
                    >
                        Review and accept
                    </button>
                    <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => setConfirm("reject")}
                    >
                        Decline proposal
                    </button>
                </>
            )}
            {((debt.status === "pending" && creator) ||
                (debt.status === "acknowledged" && creditor)) && (
                <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => setConfirm("cancel")}
                >
                    {debt.status === "pending"
                        ? "Withdraw proposal"
                        : "Cancel / forgive remaining debt"}
                </button>
            )}
            {confirm && (
                <div className="notice">
                    <p>
                        {confirm === "accept"
                            ? "I acknowledge these terms and this counterparty account."
                            : confirm === "reject"
                              ? "Decline this proposal? Neither balance will change."
                              : "Cancel this debt? Both parties will see the cancellation and its history."}
                    </p>
                    <button
                        className="button primary"
                        disabled={busy}
                        onClick={() =>
                            void action("/response", { action: confirm })
                        }
                    >
                        Confirm {confirm}
                    </button>
                    <button
                        className="text-button"
                        onClick={() => setConfirm("")}
                    >
                        Go back
                    </button>
                </div>
            )}
            {debt.status === "acknowledged" && debt.outstanding > 0 && (
                <>
                    <h3>
                        {creditor
                            ? "Record money received"
                            : "Submit a payment"}
                    </h3>
                    <p>
                        {creditor
                            ? "Record only money you have already received."
                            : "The creditor will review your payment. Your balance changes after confirmation."}
                    </p>
                    <form onSubmit={(e) => void payment(e)} key={debt.id}>
                        <div className="form-grid">
                            <Label title="Payment amount (₱)">
                                <input
                                    className="field"
                                    name="amount"
                                    inputMode="decimal"
                                    defaultValue={(available / 100).toFixed(2)}
                                    required
                                />
                            </Label>
                            <Label title="Payment method">
                                <select className="field" name="method">
                                    {[
                                        "GCash",
                                        "Maya",
                                        "Bank Transfer",
                                        "Cash",
                                        "Other",
                                    ].map((m) => (
                                        <option key={m}>{m}</option>
                                    ))}
                                </select>
                            </Label>
                            <Label title="Payment date">
                                <input
                                    className="field"
                                    name="date"
                                    type="date"
                                    defaultValue={today()}
                                    min={debt.date}
                                    max={today()}
                                    required
                                />
                            </Label>
                            <Label title="Reference (optional)">
                                <input
                                    className="field"
                                    name="reference"
                                    maxLength={100}
                                />
                            </Label>
                        </div>
                        <AttachmentInput
                            value={attachment}
                            onChange={setAttachment}
                            onError={setError}
                        />
                        <button
                            className="button primary"
                            disabled={busy || available <= 0}
                        >
                            {creditor
                                ? "Record received payment"
                                : "Submit for creditor review"}
                        </button>
                    </form>
                    {creditor && (
                        <button
                            className="button secondary"
                            disabled={busy}
                            onClick={() =>
                                onRemind
                                    ? onRemind()
                                    : window.location.assign("/reminders")
                            }
                        >
                            Compose reminder to @{debt.debtor.username}
                        </button>
                    )}
                </>
            )}
            <h3>Shared payment history</h3>
            {!debt.payments.length && <p>No payments recorded.</p>}
            {debt.payments.map((p) => (
                <div className="linked-payment" key={p.id}>
                    <b>
                        {money(p.amount)} · {p.status}
                    </b>
                    <small>
                        {formatDate(p.date)} · {p.method}
                        {p.reference ? ` · ${p.reference}` : ""}
                    </small>
                    {p.attachment && (
                        <a
                            className="text-button"
                            href={p.attachment.data}
                            download={p.attachment.name}
                        >
                            Download payment evidence
                        </a>
                    )}
                    {p.status === "submitted" && creditor && (
                        <div>
                            <button
                                className="button primary"
                                disabled={busy}
                                onClick={() =>
                                    void action(`/payments/${p.id}/review`, {
                                        action: "confirm",
                                    })
                                }
                            >
                                Confirm receipt
                            </button>
                            <button
                                className="button secondary"
                                disabled={busy}
                                onClick={() =>
                                    void action(`/payments/${p.id}/review`, {
                                        action: "dispute",
                                    })
                                }
                            >
                                Dispute payment
                            </button>
                        </div>
                    )}
                </div>
            ))}
            {sourceHistory && (
                <details>
                    <summary>
                        Original private record and earlier history
                    </summary>
                    <p>
                        {sourceHistory.person} · Original{" "}
                        {money(sourceHistory.amount)}
                    </p>
                    <p>{sourceHistory.notes}</p>
                    {sourceHistory.payments.map((p) => (
                        <p key={p.id}>
                            {formatDate(p.date)} · {money(p.amount)} ·{" "}
                            {p.status}
                        </p>
                    ))}
                    {sourceHistory.history?.map((entry, index) => (
                        <p key={index}>
                            {formatDate(entry.date)} · {entry.message}
                        </p>
                    ))}
                </details>
            )}
            {error && (
                <p className="notice error" role="alert">
                    {error}
                </p>
            )}
            {notice && (
                <p className="notice" role="status">
                    {notice}
                </p>
            )}
        </div>
    );
}

export function ManualLinkPanel({
    debt,
    sharing,
    children,
    enabled = true,
}: {
    debt: Debt;
    sharing: Sharing;
    children: ReactNode;
    enabled?: boolean;
}) {
    const [link, setLink] = useState(false),
        [email, setEmail] = useState(""),
        [url, setUrl] = useState(""),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false);
    const { session } = useAuth();
    async function invitation(action: "create" | "revoke") {
        setBusy(true);
        setError("");
        try {
            const { body } = await session.api.request<{
                data: { url: string | null };
            }>("/debt-invitations", {
                method: "POST",
                body: { source_record_id: debt.id, action, email },
                idempotencyKey: crypto.randomUUID(),
            });
            setUrl(body?.data.url ?? "");
        } catch (f) {
            setError(describeError(f));
        } finally {
            setBusy(false);
        }
    }
    if (!enabled) return <>{children}</>;
    return (
        <>
            {children}
            <section className="manual-link-panel">
                <h3>Manual / unregistered contact</h3>
                <p>
                    This is a private record. Recipient notifications are
                    disabled. Link an actual account only after confirming the
                    person.
                </p>
                <button
                    className="button secondary"
                    onClick={() => setLink(!link)}
                >
                    Find and link a registered account
                </button>
                {link && (
                    <AccountDebtForm
                        state={{
                            version: 1,
                            profile: { name: "", displayName: "", email: "" },
                            debts: [],
                            groups: [],
                            bills: [],
                            reminders: [],
                            notifications: [],
                        }}
                        source={debt}
                        sharing={sharing}
                        onClose={() => setLink(false)}
                        onSave={() => {}}
                    />
                )}
                <details>
                    <summary>Invite an unregistered person securely</summary>
                    <p>
                        Enter their email, then share the secure link privately.
                        They must register, verify that exact email, and accept.
                        The source is reserved until expiry or revocation.
                    </p>
                    <Label title="Recipient email">
                        <input
                            type="email"
                            className="field"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </Label>
                    <button
                        className="button secondary"
                        disabled={busy || !email}
                        onClick={() => void invitation("create")}
                    >
                        Create 7-day invitation
                    </button>
                    <button
                        className="text-button"
                        disabled={busy}
                        onClick={() => void invitation("revoke")}
                    >
                        Revoke active invitation
                    </button>
                    {url && (
                        <Label title="Share this invitation privately">
                            <input
                                className="field"
                                value={url}
                                readOnly
                                onFocus={(e) => e.target.select()}
                            />
                        </Label>
                    )}
                </details>
                {error && (
                    <p className="notice error" role="alert">
                        {error}
                    </p>
                )}
            </section>
        </>
    );
}

export function DebtInvitationPage() {
    const { token } = useParams(),
        { session } = useAuth(),
        navigate = useNavigate();
    const [invitation, setInvitation] = useState<{
            sender: Account;
            description: string;
            amount: number;
            direction: string;
            date: string;
            due_date: string | null;
            expires_at: string;
            debt_id: string | null;
        } | null>(null),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false),
        [agree, setAgree] = useState(false);
    useEffect(() => {
        let alive = true;
        session.api
            .request<{ data: NonNullable<typeof invitation> }>(
                `/debt-invitations/${token}`,
            )
            .then(({ body }) => {
                if (alive && body) setInvitation(body.data);
            })
            .catch((f) => {
                if (alive) setError(describeError(f));
            });
        return () => {
            alive = false;
        };
    }, [session, token]);
    async function claim() {
        setBusy(true);
        setError("");
        try {
            const { body } = await session.api.request<{ data: SharedDebt }>(
                `/debt-invitations/${token}/claim`,
                {
                    method: "POST",
                    body: {},
                    idempotencyKey: crypto.randomUUID(),
                },
            );
            if (body)
                navigate(`/utang/linked-${body.data.id}`, { replace: true });
        } catch (f) {
            setError(describeError(f));
        } finally {
            setBusy(false);
        }
    }
    return (
        <main className="invitation-page">
            <Link className="text-button" to="/dashboard">
                UtangPH · Back to workspace
            </Link>
            <h1>A shared record, by agreement.</h1>
            {invitation && (
                <>
                    <AccountIdentity account={invitation.sender} />
                    <h2>{invitation.description}</h2>
                    <p>
                        {invitation.direction === "borrowed"
                            ? "You would owe"
                            : "You would be owed"}{" "}
                        {money(invitation.amount)}
                    </p>
                    <p>
                        Transaction {formatDate(invitation.date)} · Due{" "}
                        {formatDate(invitation.due_date ?? undefined)} · Expires{" "}
                        {formatDate(invitation.expires_at)}
                    </p>
                    <label className="checkbox-label">
                        <input
                            type="checkbox"
                            checked={agree}
                            onChange={(e) => setAgree(e.target.checked)}
                        />
                        I recognize this account and agree to these debt terms.
                    </label>
                    <button
                        className="button primary"
                        disabled={!agree || busy}
                        onClick={() => void claim()}
                    >
                        {busy
                            ? "Accepting…"
                            : invitation.debt_id
                              ? "Open accepted debt"
                              : "Accept and link debt"}
                    </button>
                </>
            )}
            {error && (
                <p className="notice error" role="alert">
                    {error}
                </p>
            )}
        </main>
    );
}

export async function removeWebPush(api: ApiClient, userId: string) {
    const id = localStorage.getItem(`utangph.push.${userId}`);
    if (!id) return;
    const registration =
        await navigator.serviceWorker?.getRegistration("/push-sw.js");
    await (await registration?.pushManager.getSubscription())?.unsubscribe();
    await api
        .request(`/push/subscriptions/${encodeURIComponent(id)}`, {
            method: "DELETE",
        })
        .catch((f) => {
            if (!(f instanceof Error && "status" in f && f.status === 404))
                throw f;
        });
    localStorage.removeItem(`utangph.push.${userId}`);
}

export function PublicAccountSettings({
    onSaved,
}: { onSaved?: () => Promise<void> } = {}) {
    const { session, user } = useAuth();
    const [message, setMessage] = useState(""),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false);
    const photo = useProfilePhoto(user?.public_avatar);
    async function verifyEmail(resend: boolean) {
        setBusy(true);
        setError("");
        setMessage("");
        try {
            if (resend) {
                await session.sendVerification();
                setMessage(
                    "Verification email requested. Check your inbox and spam folder.",
                );
            } else {
                await session.refresh();
                setMessage("Account verification status refreshed.");
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }
    async function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (photo.reading || photo.error) return;
        const fields = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await session.api.request("/account/profile", {
                method: "PUT",
                body: {
                    username: String(fields.get("username"))
                        .trim()
                        .toLowerCase(),
                    display_name: String(fields.get("display_name")).trim(),
                    avatar: photo.avatar,
                },
            });
            await session.refresh();
            await onSaved?.();
            setMessage("Public account identity saved.");
        } catch (f) {
            setError(describeError(f));
        } finally {
            setBusy(false);
        }
    }
    async function enablePush() {
        setBusy(true);
        setError("");
        try {
            if (
                !("serviceWorker" in navigator) ||
                !("PushManager" in window) ||
                !("Notification" in window)
            )
                throw new Error(
                    "This browser does not support push notifications.",
                );
            const { body } = await session.api.request<{
                data: { web_enabled: boolean; web_public_key: string | null };
            }>("/push/config");
            if (!body?.data.web_enabled || !body.data.web_public_key)
                throw new Error(
                    "Browser push is awaiting deployment setup. Your in-app notifications remain available.",
                );
            const permission = await Notification.requestPermission();
            if (permission !== "granted")
                throw new Error(
                    "Notification permission was not granted. You can change it in browser settings.",
                );
            const registration = await navigator.serviceWorker.register(
                "/push-sw.js",
                { scope: "/" },
            );
            await navigator.serviceWorker.ready;
            const key = body.data.web_public_key;
            const bytes = Uint8Array.from(
                atob(key.replace(/-/g, "+").replace(/_/g, "/")),
                (c) => c.charCodeAt(0),
            );
            const subscription =
                (await registration.pushManager.getSubscription()) ??
                (await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: bytes,
                }));
            const { body: saved } = await session.api.request<{
                data: { id: string };
            }>("/push/subscriptions", {
                method: "PUT",
                body: {
                    kind: "web",
                    credentials: {
                        endpoint: subscription.endpoint,
                        keys: subscription.toJSON().keys,
                    },
                },
            });
            if (!saved) throw new Error("The subscription was not saved.");
            localStorage.setItem(`utangph.push.${user!.id}`, saved.data.id);
            setMessage("Push notifications enabled for this browser.");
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
    return (
        <section className="panel public-account-settings">
            <h2>Your public account</h2>
            <p>
                This identity appears in account search. Your private profile
                and contact information stay private.
            </p>
            {!user?.email_verified_at && (
                <div className="notice verification-notice">
                    <p>
                        Verify your email before linking debts with another
                        account.
                    </p>
                    <button
                        type="button"
                        className="button secondary"
                        disabled={busy}
                        onClick={() => void verifyEmail(true)}
                    >
                        Resend verification email
                    </button>{" "}
                    <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => void verifyEmail(false)}
                    >
                        Refresh verification status
                    </button>
                </div>
            )}
            <form onSubmit={(e) => void save(e)}>
                <div className="form-grid">
                    <Label title="Unique username">
                        <input
                            className="field"
                            name="username"
                            defaultValue={user?.username}
                            pattern="[a-z0-9][a-z0-9_]{2,29}"
                            minLength={3}
                            maxLength={30}
                            required
                        />
                    </Label>
                    <Label title="Public display name">
                        <input
                            className="field"
                            name="display_name"
                            defaultValue={
                                user?.public_display_name ?? user?.name
                            }
                            maxLength={80}
                            required
                        />
                    </Label>
                </div>
                <Label title="Public avatar (optional)">
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={busy}
                        onChange={(e) => void photo.select(e.target.files?.[0])}
                    />
                    <small>JPG, PNG or WebP · Up to 5 MB</small>
                </Label>
                {photo.avatar && (
                    <>
                        <img
                            src={photo.avatar}
                            alt="Public avatar preview"
                            className="public-avatar-preview"
                        />
                        <button
                            className="text-button"
                            type="button"
                            disabled={busy}
                            onClick={photo.remove}
                        >
                            Remove public photo
                        </button>
                    </>
                )}
                <button
                    className="button primary"
                    disabled={busy || photo.reading || !!photo.error}
                >
                    Save public identity
                </button>
            </form>
            <h3>Device notifications</h3>
            <p>
                Debt updates always appear in your in-app feed. Push requires
                your permission on each device.
            </p>
            <button
                className="button secondary"
                disabled={busy}
                onClick={() => void enablePush()}
            >
                Enable browser push
            </button>
            <button
                className="text-button"
                disabled={busy}
                onClick={() => {
                    setBusy(true);
                    void removeWebPush(session.api, user!.id)
                        .then(() => setMessage("Browser push disabled."))
                        .catch((f) => setError(describeError(f)))
                        .finally(() => setBusy(false));
                }}
            >
                Disable browser push
            </button>
            {message && (
                <p role="status" className="notice">
                    {message}
                </p>
            )}
            {(photo.error || error) && (
                <p role="alert" className="notice error">
                    {photo.error || error}
                </p>
            )}
        </section>
    );
}
