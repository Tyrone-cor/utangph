import type { ApiClient } from "@untangph/api-client";
import type { Reminder } from "./finance";
import type { SharedDebt } from "./sharing";

export interface ServerReminder {
    id: string;
    sender_id: string;
    recipient_id: string;
    debt_id: string;
    client_id: string;
    message: string;
    timezone: string;
    scheduled_at: string;
    available_at: string;
    status: Reminder["status"];
    sent_at: string | null;
    notification_id: string | null;
    cancel_reason: string | null;
    revision: number;
    created_at: string;
}

export function scheduleParts(instant: string, timezone: string) {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date(instant));
    const part = (name: string) => parts.find((p) => p.type === name)!.value;
    return {
        date: `${part("year")}-${part("month")}-${part("day")}`,
        time: `${part("hour")}:${part("minute")}`,
    };
}

// Resolve wall-clock input using the selected IANA zone, independent of device zone.
export function scheduledInstant(
    date: string,
    time: string,
    timezone: string,
): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
        throw new Error(
            "Choose a date and time in YYYY-MM-DD and HH:mm format.",
        );
    const wall = Date.parse(`${date}T${time}:00Z`);
    if (!Number.isFinite(wall))
        throw new Error("Choose a valid date and time.");
    const matches = new Set<number>();
    try {
        const offsets = new Set<number>();
        for (let hours = -36; hours <= 36; hours += 6) {
            const sample = wall + hours * 3600000;
            const local = scheduleParts(
                new Date(sample).toISOString(),
                timezone,
            );
            offsets.add(Date.parse(`${local.date}T${local.time}:00Z`) - sample);
        }
        for (const offset of offsets) {
            const candidate = wall - offset;
            const local = scheduleParts(
                new Date(candidate).toISOString(),
                timezone,
            );
            if (local.date === date && local.time === time)
                matches.add(candidate);
        }
    } catch {
        throw new Error("Choose a valid IANA time zone, such as Asia/Manila.");
    }
    if (matches.size !== 1)
        throw new Error(
            "This time is skipped or repeated by a daylight-saving change. Choose another time.",
        );
    const instant = [...matches][0];
    if (instant <= Date.now())
        throw new Error("Choose a future date and time.");
    return new Date(instant).toISOString();
}

export function projectReminder(
    row: ServerReminder,
    debts: SharedDebt[],
): Reminder {
    const debt = debts.find((item) => item.id === row.debt_id);
    return {
        id: `server-${row.id}`,
        person: debt?.debtor.display_name ?? "Recipient",
        title: debt?.description ?? "Payment reminder",
        message: row.message,
        date: scheduleParts(row.scheduled_at, row.timezone).date,
        scheduledAt: row.scheduled_at,
        availableAt: row.available_at,
        timezone: row.timezone,
        serverId: row.id,
        revision: row.revision,
        cancelReason: row.cancel_reason ?? undefined,
        status: row.status,
        channel: "in-app",
        sentAt: row.sent_at ?? undefined,
        account: {
            recipientId: row.recipient_id,
            sharedDebtId: row.debt_id,
            requestId: row.client_id,
            notificationId: row.notification_id ?? undefined,
        },
    };
}

export async function createAccountReminder(
    api: ApiClient,
    reminder: Reminder,
    timezone: string,
    scheduledAt?: string,
): Promise<ServerReminder> {
    if (!reminder.account) throw new Error("Choose a registered recipient.");
    const { body } = await api.request<{ data: ServerReminder }>("/reminders", {
        method: "POST",
        idempotencyKey: reminder.account.requestId,
        body: {
            debt_id: reminder.account.sharedDebtId,
            recipient_id: reminder.account.recipientId,
            client_id: reminder.account.requestId,
            message: reminder.message,
            delivery: scheduledAt ? "later" : "now",
            timezone,
            ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
        },
    });
    return checkedReminder(body?.data);
}

export type ReminderChange =
    | { action: "send" | "cancel" }
    | {
          action: "update";
          message: string;
          timezone: string;
          scheduled_at: string;
      };
export async function updateAccountReminder(
    api: ApiClient,
    reminder: Reminder,
    change: ReminderChange,
): Promise<ServerReminder> {
    if (!reminder.serverId || !reminder.revision)
        throw new Error("Refresh to load the saved reminder.");
    const { body } = await api.request<{ data: ServerReminder }>(
        `/reminders/${reminder.serverId}`,
        {
            method: "PUT",
            body: { ...change, revision: reminder.revision },
        },
    );
    return checkedReminder(body?.data);
}

function checkedReminder(row: ServerReminder | undefined): ServerReminder {
    if (
        !row?.id ||
        !["scheduled", "sent", "cancelled"].includes(row.status) ||
        !Number.isSafeInteger(row.revision)
    )
        throw new Error(
            "The reminder response could not be confirmed. Retry safely with the same details.",
        );
    return row;
}

export function reminderSchedule(reminder: Reminder): string {
    if (!reminder.scheduledAt || !reminder.timezone) return reminder.date;
    const local = scheduleParts(reminder.scheduledAt, reminder.timezone);
    return `${local.date} ${local.time} (${reminder.timezone})`;
}
