import { afterEach, expect, it, vi } from "vitest";
import { createApiClient } from "@untangph/api-client";
import { createEmptyState } from "../../shared/finance";
import { privateChanges, projectSharing } from "../../shared/sharing";
import {
    createAccountReminder,
    projectReminder,
    scheduledInstant,
    updateAccountReminder,
} from "../../shared/reminders";
import type { ServerReminder } from "../../shared/reminders";

afterEach(() => vi.useRealTimers());

const row: ServerReminder = {
    id: "reminder-id",
    sender_id: "sender",
    recipient_id: "recipient",
    debt_id: "debt-id",
    client_id: "stable-client-id",
    message: "Please update me about dinner.",
    timezone: "Asia/Manila",
    scheduled_at: "2027-01-01T01:30:00Z",
    available_at: "2027-01-01T01:30:00Z",
    status: "scheduled",
    revision: 1,
    sent_at: null,
    notification_id: null,
    cancel_reason: null,
    created_at: "2026-11-22T00:00:00Z",
};

it.each([
    ["Asia/Manila", "2027-01-01", "00:15", "2026-12-31T16:15:00.000Z"],
    ["America/New_York", "2027-07-01", "09:30", "2027-07-01T13:30:00.000Z"],
    ["America/New_York", "2027-01-01", "09:30", "2027-01-01T14:30:00.000Z"],
    ["Asia/Kathmandu", "2027-01-01", "09:30", "2027-01-01T03:45:00.000Z"],
])(
    "resolves %s schedules independently of the browser or phone zone",
    (zone, date, time, expected) => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
        expect(scheduledInstant(date, time, zone)).toBe(expected);
    },
);

it.each([
    ["2027-03-14", "02:30", "America/New_York"],
    ["2027-11-07", "01:30", "America/New_York"],
    ["2027-02-30", "09:00", "Asia/Manila"],
    ["2020-01-01", "09:00", "Asia/Manila"],
    ["2027-01-01", "25:00", "Asia/Manila"],
    ["2027-01-01", "09:00", "Invalid/Zone"],
])(
    "refuses invalid, past, skipped or ambiguous wall time %s %s %s",
    (date, time, zone) => {
        expect(() => scheduledInstant(date, time, zone)).toThrow();
    },
);

it("synchronizes server statuses without persisting stale projections in the private workspace", () => {
    const state = createEmptyState();
    const draft = projectReminder(row, []);
    state.reminders = [{ ...draft, id: "legacy", serverId: undefined }];
    const projected = projectSharing(state, [], [], "sender", [
        {
            ...row,
            status: "sent",
            sent_at: "2027-01-01T01:30:01Z",
            notification_id: "notice",
            revision: 2,
        },
    ]);
    expect(projected.reminders).toHaveLength(1);
    expect(projected.reminders[0]).toMatchObject({
        status: "sent",
        revision: 2,
        account: { notificationId: "notice" },
    });
    expect(privateChanges(projected, state, []).reminders).toEqual([]);
});

it("uses the same durable API and stable creation identifier from either client", async () => {
    const fetcher = vi
        .fn<typeof fetch>()
        .mockImplementation(async () =>
            Response.json({ data: row }, { status: 201 }),
        );
    const api = createApiClient({
        baseUrl: "https://api.example.test/v1",
        fetch: fetcher,
    });
    const reminder = projectReminder(row, []);
    await createAccountReminder(api, reminder, row.timezone, row.scheduled_at);
    await createAccountReminder(api, reminder, row.timezone, row.scheduled_at);
    const first = fetcher.mock.calls[0][1]!;
    const retry = fetcher.mock.calls[1][1]!;
    expect(new Headers(first.headers).get("Idempotency-Key")).toBe(
        row.client_id,
    );
    expect(retry.body).toBe(first.body);
    expect(JSON.parse(String(first.body))).toMatchObject({
        delivery: "later",
        scheduled_at: row.scheduled_at,
        timezone: row.timezone,
    });
    await updateAccountReminder(api, reminder, { action: "cancel" });
    expect(String(fetcher.mock.calls[2][0])).toBe(
        `https://api.example.test/v1/reminders/${row.id}`,
    );
    expect(JSON.parse(String(fetcher.mock.calls[2][1]!.body))).toEqual({
        action: "cancel",
        revision: 1,
    });
});
