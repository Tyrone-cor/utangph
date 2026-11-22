import type { ApiClient } from "@untangph/api-client";
import type { Reminder } from "../../shared/finance";
import {
    updateAccountReminder,
    projectReminder,
} from "../../shared/reminders";
import type { AccountNotice, SharedDebt } from "../../shared/sharing";

export async function deliverReminder(
    workspace: { debts: SharedDebt[] },
    api: ApiClient,
    userId: string,
    reminder: Reminder,
): Promise<Reminder> {
    if (reminder.serverId) {
        const row = await updateAccountReminder(api, reminder, {
            action: "send",
        });

        return projectReminder(row, workspace.debts);
    }
    const account = reminder.account;
    const debt = workspace.debts.find((d) => d.id === account?.sharedDebtId);
    if (
        !account ||
        !debt ||
        debt.creditor.id !== userId ||
        debt.debtor.id !== account.recipientId ||
        debt.status !== "acknowledged" ||
        debt.outstanding <= 0
    )
        throw new Error(
            "This reminder needs an accepted shared debt with an outstanding balance for this recipient. Refresh and try again.",
        );
    const { body } = await api.request<{ data: AccountNotice }>(
        `/debts/${debt.id}/reminders`,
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
        notice.debt_id !== debt.id ||
        notice.sender_id !== userId
    )
        throw new Error(
            "The delivery could not be confirmed. Your draft is kept; retry safely.",
        );
    return {
        ...reminder,
        status: "sent",
        sentAt: notice.created_at,
        message: notice.message,
        account: { ...account, notificationId: notice.id },
    };
}
