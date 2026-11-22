import type { ApiClient } from "@untangph/api-client";
import type { AppState, Attachment, Debt } from "./finance";
import { formatMoney as money } from "./finance";
import { projectReminder } from "./reminders";
import type { ServerReminder } from "./reminders";

export interface Account {
    id: string;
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
            ? (new URL(next[1], "https://pagination.invalid").searchParams.get(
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
    reminders: ServerReminder[] = [],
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
            person: other.display_name,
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
        reminders: [
            ...reminders.map((row) => projectReminder(row, debts)),
            ...privateState.reminders.filter(
                (draft) =>
                    !draft.serverId &&
                    !reminders.some(
                        (row) => row.client_id === draft.account?.requestId,
                    ),
            ),
        ],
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
        reminders: next.reminders.filter((reminder) => !reminder.serverId),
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
