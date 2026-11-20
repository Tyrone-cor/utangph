import type { AppState } from "./finance";

const wireNames: Record<string, string> = {
    displayName: "display_name",
    paymentMethods: "payment_methods",
    weeklyDigest: "weekly_digest",
    dueDate: "due_date",
    groupId: "group_id",
    billId: "bill_id",
    debtId: "debt_id",
    customAmounts: "custom_amounts",
    recordedBy: "recorded_by",
    sentAt: "sent_at",
    recipientId: "recipient_id",
    sharedDebtId: "shared_debt_id",
    requestId: "request_id",
    notificationId: "notification_id",
};
const clientNames = Object.fromEntries(
    Object.entries(wireNames).map(([client, wire]) => [wire, client]),
);
const participantMaps = new Set([
    "shares",
    "paid",
    "balances",
    "customAmounts",
    "custom_amounts",
    "percentages",
]);

function translate(
    value: unknown,
    names: Record<string, string>,
    preserveKeys = false,
): unknown {
    if (Array.isArray(value))
        return value.map((item) => translate(item, names));
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            preserveKeys ? key : (names[key] ?? key),
            translate(
                key === "account" && typeof item === "object" && item !== null
                    ? Object.fromEntries(
                          Object.entries(item).filter(
                              ([field]) => field !== "username",
                          ),
                      )
                    : item,
                names,
                participantMaps.has(key),
            ),
        ]),
    );
}

export function encodeWorkspace(state: AppState): unknown {
    return translate(state, wireNames);
}

export function decodeWorkspace(value: unknown): AppState {
    const state = translate(value, clientNames);
    if (
        typeof state !== "object" ||
        !state ||
        !("version" in state) ||
        state.version !== 1 ||
        !("profile" in state) ||
        typeof state.profile !== "object" ||
        !state.profile ||
        !("name" in state.profile) ||
        typeof state.profile.name !== "string" ||
        !("displayName" in state.profile) ||
        typeof state.profile.displayName !== "string" ||
        !("email" in state.profile) ||
        typeof state.profile.email !== "string" ||
        !["debts", "groups", "bills", "reminders", "notifications"].every(
            (key) => key in state && Array.isArray(Reflect.get(state, key)),
        )
    ) {
        throw new Error(
            "The workspace response is invalid. Your records have not been replaced.",
        );
    }
    // Nested records are validated by the authenticated workspace API before persistence.
    return state as AppState;
}
