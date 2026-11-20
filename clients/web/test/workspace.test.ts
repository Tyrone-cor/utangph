import { expect, it } from "vitest";
import { addBill, createDemoState, createEmptyState } from "../src/finance";
import { decodeWorkspace, encodeWorkspace } from "../src/workspace";

it("round-trips the complete ledger through the API naming convention", () => {
    const state = createDemoState("2026-11-14");
    const wire = encodeWorkspace(state);
    expect(wire).toHaveProperty("profile.display_name", "Joaquin");
    expect(wire).not.toHaveProperty("profile.displayName");
    expect(decodeWorkspace(wire)).toEqual(state);
});

it("preserves participant names that look like document property names", () => {
    const state = addBill(createEmptyState(), {
        title: "Dinner",
        amount: 100,
        participants: ["You", "displayName", "group_id"],
        mode: "equal",
    });
    expect(decodeWorkspace(encodeWorkspace(state))).toEqual(state);
});

it("round trips account recipient and delivery metadata with legacy private reminders", () => {
    const state = createDemoState();
    state.reminders.push({
        id: "account-draft",
        person: "Juan",
        title: "Dinner",
        message: "My personalized reminder",
        date: "2026-11-20",
        status: "scheduled",
        channel: "in-app",
        account: {
            recipientId: "01KAXQ6PH4B7MYFWKXJPT6KEK4",
            sharedDebtId: "01KAXQ6PH4B7MYFWKXJPT6KEK5",
            requestId: "24b9ff08-2b6b-4345-9e60-7adc5c50b5dd",
        },
    });
    const wire = encodeWorkspace(state);
    expect(wire).toHaveProperty(
        "reminders." + (state.reminders.length - 1) + ".account.recipient_id",
        "01KAXQ6PH4B7MYFWKXJPT6KEK4",
    );
    expect(decodeWorkspace(wire)).toEqual(state);
});

it("rejects malformed and unsupported responses before displaying them", () => {
    for (const value of [
        null,
        "",
        {},
        { version: 2 },
        { version: 1, profile: { name: "Test" } },
    ]) {
        expect(() => decodeWorkspace(value)).toThrow();
    }
});

it("discards legacy recipient usernames when reading or saving reminders", () => {
    const state = createEmptyState();
    state.reminders.push({
        id: "legacy-account-reminder",
        person: "Juan",
        title: "Dinner",
        date: "2026-11-20",
        status: "scheduled",
        channel: "in-app",
        account: {
            recipientId: "recipient-id",
            sharedDebtId: "shared-debt-id",
            requestId: "request-id",
            ...{ username: "private_handle" },
        },
    });
    const wire = encodeWorkspace(state);
    expect(wire).not.toHaveProperty("reminders.0.account.username");
    const legacy = {
        ...(wire as object),
        reminders: [
            {
                ...state.reminders[0],
                account: {
                    recipient_id: "recipient-id",
                    shared_debt_id: "shared-debt-id",
                    request_id: "request-id",
                    username: "private_handle",
                },
            },
        ],
    };
    const decoded = decodeWorkspace(legacy);
    expect(decoded.reminders[0].account).toEqual({
        recipientId: "recipient-id",
        sharedDebtId: "shared-debt-id",
        requestId: "request-id",
    });
    expect(decoded.reminders[0].person).toBe("Juan");
});
