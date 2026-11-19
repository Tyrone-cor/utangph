// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
    waitFor,
} from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { App } from "../src/App";
import { Reports, exportRecords } from "../src/Pages";
import {
    createDemoState,
    recordPayment,
    today,
    shiftDate,
    getGoalSummary,
} from "../src/finance";
import type { AppState } from "../src/finance";

function start(path = "/demo/dashboard", state = createDemoState()) {
    localStorage.setItem("utangph.demo.v1", JSON.stringify(state));
    window.history.replaceState({}, "", path);
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        vi.fn(),
    );
    return render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
}
const stored = (): AppState =>
    JSON.parse(localStorage.getItem("utangph.demo.v1")!);
const change = (
    label: string,
    value: string,
    root: Pick<typeof screen, "getByLabelText"> = screen,
) => fireEvent.change(root.getByLabelText(label), { target: { value } });
beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("additional financial user journeys", () => {
    it("recovers an incomplete demo document instead of crashing", async () => {
        start("/demo/dashboard", {
            version: 1,
            debts: [],
        } as unknown as AppState);
        expect(
            await screen.findByRole("heading", { name: /Joaquin/ }),
        ).toBeTruthy();
        expect(stored().groups).toHaveLength(3);
    });
    it("edits a private debt while retaining its payment history", async () => {
        const state = recordPayment(createDemoState(), "debt-juan", {
            amount: 10000,
            method: "Cash",
        });
        start("/demo/utang/debt-juan", state);
        const dialog = within(await screen.findByRole("dialog"));
        fireEvent.click(dialog.getByRole("button", { name: /Edit/ }));
        change("What was it for?", "Updated dinner notes");
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        await screen.findByText("Utang updated. History preserved.");
        expect(stored().debts.find((d) => d.id === "debt-juan")).toMatchObject({
            description: "Updated dinner notes",
            payments: [{ amount: 10000 }],
        });
    });
    it("cancels and archives a debt without removing its history", async () => {
        start("/demo/utang/debt-juan");
        fireEvent.click(
            within(await screen.findByRole("dialog")).getByRole("button", {
                name: "Cancel utang",
            }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm cancel" }));
        await waitFor(() =>
            expect(
                stored().debts.find((d) => d.id === "debt-juan")?.status,
            ).toBe("cancelled"),
        );
        fireEvent.click(screen.getByRole("button", { name: "Archive record" }));
        fireEvent.click(
            screen.getByRole("button", { name: "Confirm archive" }),
        );
        await waitFor(() =>
            expect(
                stored().debts.find((d) => d.id === "debt-juan")?.archived,
            ).toBe(true),
        );
    });
    it.each(["confirm", "dispute"])(
        "requires an explicit decision to %s pending payment evidence",
        async (decision) => {
            const state = recordPayment(
                createDemoState(),
                "debt-juan",
                { id: "pending", amount: 10000, method: "GCash" },
                "submit",
            );
            start("/demo/utang/debt-juan", state);
            fireEvent.click(
                within(await screen.findByRole("dialog")).getByRole("button", {
                    name:
                        decision === "confirm"
                            ? "Confirm receipt in tracker"
                            : "Dispute",
                }),
            );
            expect(
                stored().debts.find((d) => d.id === "debt-juan")?.payments[0]
                    .status,
            ).toBe("submitted");
            fireEvent.click(
                screen.getByRole("button", {
                    name:
                        decision === "confirm"
                            ? "Confirm receipt"
                            : "Confirm dispute",
                }),
            );
            await waitFor(() =>
                expect(
                    stored().debts.find((d) => d.id === "debt-juan")
                        ?.payments[0].status,
                ).toBe(decision === "confirm" ? "confirmed" : "disputed"),
            );
        },
    );
    it.each(["Custom amounts", "Percentages", "By item"])(
        "saves a bill through the %s form",
        async (mode) => {
            start();
            fireEvent.click(
                await screen.findByRole("button", {
                    name: /Split a bill Share/,
                }),
            );
            const dialog = within(screen.getByRole("dialog"));
            change("Bill name", "Audit dinner", dialog);
            change("Bill subtotal (₱)", "100", dialog);
            change("Participant 2 name", "Ana", dialog);
            fireEvent.click(dialog.getByRole("button", { name: mode }));
            if (mode === "Custom amounts") {
                change("Share for You", "60", dialog);
                change("Share for Ana", "40", dialog);
            } else if (mode === "Percentages") {
                change("Percentage for You", "60", dialog);
                change("Percentage for Ana", "40", dialog);
            } else {
                change("Item name", "Dinner", dialog);
                change("Item amount (₱)", "100", dialog);
            }
            fireEvent.click(
                dialog.getByRole("button", { name: "Save split bill" }),
            );
            await screen.findByText("Your bill has been split successfully.");
            expect(stored().bills[0].result.shares).toEqual(
                mode === "By item"
                    ? { You: 5000, Ana: 5000 }
                    : { You: 6000, Ana: 4000 },
            );
            expect(
                stored().debts.filter((d) => d.billId === stored().bills[0].id),
            ).toHaveLength(1);
        },
    );
    it("keeps the ledger unchanged when browser storage rejects a save", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", { name: /Add utang Lend/ }),
        );
        const previous = stored();
        change("Who owes you?", "Storage failure");
        change("Amount (₱)", "10");
        change("What was it for?", "Test");
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new DOMException("Quota exceeded", "QuotaExceededError");
        });
        fireEvent.click(screen.getByRole("button", { name: "Add utang" }));
        await within(screen.getByRole("dialog")).findByText(
            /Your browser could not save these changes/,
        );
        expect(stored()).toEqual(previous);
        expect(screen.getByRole("dialog")).toBeTruthy();
    });
});

describe("groups, reminders and account settings", () => {
    it("marks notifications read and persists the unread count", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", {
                name: "Notifications, 2 unread",
            }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Mark all read" }));
        await screen.findByText("All notifications marked as read");
        expect(stored().notifications.every((n) => n.read)).toBe(true);
        expect(
            screen.getByRole("button", { name: "Notifications, 0 unread" }),
        ).toBeTruthy();
    });
    it("creates a manual reminder with its edited message", async () => {
        start("/demo/reminders");
        fireEvent.click(
            await screen.findByRole("button", { name: "Schedule reminder" }),
        );
        const dialog = within(screen.getByRole("dialog"));
        change("Related utang", "debt-juan", dialog);
        change("Your message", "Hi Juan, friendly audit follow-up!", dialog);
        change("Remind me on", shiftDate(today(), 5), dialog);
        fireEvent.click(
            dialog.getByRole("button", { name: "Schedule reminder" }),
        );
        await screen.findByText("Reminder scheduled in your workspace.");
        expect(stored().reminders[0]).toMatchObject({
            debtId: "debt-juan",
            person: "Juan D.",
            message: "Hi Juan, friendly audit follow-up!",
            status: "scheduled",
            channel: "in-app",
        });
    });
    it("adds a group member and rejects a duplicate spelling", async () => {
        start("/demo/groups/barkada?tab=members");
        await screen.findByLabelText("New member name");
        change("New member name", "Alex");
        fireEvent.click(screen.getByRole("button", { name: "Add member" }));
        await screen.findByText("Member added");
        change("New member name", " alex ");
        fireEvent.click(screen.getByRole("button", { name: "Add member" }));
        await screen.findByText("Enter a unique member name.");
        expect(
            stored()
                .groups.find((g) => g.id === "barkada")
                ?.members.filter((m) => m === "Alex"),
        ).toHaveLength(1);
    });
    it("confirms a contribution pledge without adding a debt repayment", async () => {
        start("/demo/groups/barkada?tab=contributions");
        fireEvent.click(
            await screen.findByRole("button", { name: "Confirm receipt" }),
        );
        await screen.findByText("Contribution self-confirmed");
        expect(getGoalSummary(stored().groups[0].goals[0]).confirmed).toBe(
            1000000,
        );
        expect(stored().debts.flatMap((d) => d.payments)).toHaveLength(1);
    });
    it("creates a contribution goal and records a separate pledge", async () => {
        start("/demo/groups/roommates?tab=contributions");
        fireEvent.click(
            await screen.findByRole("button", { name: "New goal" }),
        );
        change("Goal name", "House fund");
        change("Target amount (₱)", "200");
        fireEvent.click(screen.getByRole("button", { name: "Save goal" }));
        await screen.findByText("House fund");
        fireEvent.click(
            screen.getByRole("button", { name: "Record contribution" }),
        );
        change("Member", "Maria S.");
        change("Contribution amount (₱)", "50");
        change("Record as", "pledged");
        fireEvent.click(
            screen.getByRole("button", { name: "Save contribution" }),
        );
        await waitFor(() =>
            expect(
                stored().groups.find((g) => g.id === "roommates")?.goals[0]
                    .contributions[0],
            ).toMatchObject({
                person: "Maria S.",
                amount: 5000,
                status: "pledged",
            }),
        );
    });
    it("edits and manually completes a reminder", async () => {
        const state = createDemoState();
        state.reminders = [state.reminders[0]];
        start("/demo/reminders", state);
        fireEvent.click(
            await screen.findByRole("button", { name: "Edit reminder" }),
        );
        change("Reminder message", "A custom friendly reminder");
        change("Remind me on", shiftDate(today(), 4));
        fireEvent.click(
            screen.getByRole("button", { name: "Save reminder changes" }),
        );
        await screen.findByText("Reminder updated");
        expect(stored().reminders[0].message).toBe(
            "A custom friendly reminder",
        );
        fireEvent.click(screen.getByRole("button", { name: "I’ve sent this" }));
        await screen.findByText("Marked as sent by you");
        expect(stored().reminders[0]).toMatchObject({
            status: "sent",
            sentAt: expect.any(String),
        });
    });
    it("explains a clipboard failure without claiming a reminder was sent", async () => {
        const state = createDemoState();
        state.reminders = [state.reminders[0]];
        vi.stubGlobal("navigator", {
            ...navigator,
            clipboard: {
                writeText: vi.fn().mockRejectedValue(new Error("Unavailable")),
            },
        });
        start("/demo/reminders", state);
        fireEvent.click(
            await screen.findByRole("button", { name: "Copy message" }),
        );
        await screen.findByText(/Clipboard access is unavailable/);
        expect(stored().reminders[0].status).toBe("scheduled");
    });
    it("saves the profile and payment instructions and can remove the instructions", async () => {
        start("/demo/settings");
        await screen.findByLabelText("Display name");
        change("Display name", "Jo");
        fireEvent.click(screen.getByRole("button", { name: /Save profile/ }));
        await screen.findByText("Profile saved");
        expect(stored().profile.displayName).toBe("Jo");
        fireEvent.click(
            screen.getByRole("button", { name: "Payment details" }),
        );
        change("Payment method", "Maya");
        change("Mobile / account number", "09170000000");
        fireEvent.click(
            screen.getByRole("button", { name: "Add payment details" }),
        );
        await screen.findByText("Payment instructions saved");
        expect(stored().profile.paymentMethods).toHaveLength(2);
        fireEvent.click(
            screen.getByRole("button", { name: "Remove Maya details" }),
        );
        await screen.findByText("Payment details removed");
        expect(stored().profile.paymentMethods).toHaveLength(1);
    });
    it("persists notification preferences", async () => {
        start("/demo/settings?tab=preferences");
        fireEvent.click(
            await screen.findByRole("switch", {
                name: /In-app reminder prompts/,
            }),
        );
        await screen.findByText("Preference saved");
        expect(stored().profile.preferences?.reminders).toBe(false);
    });
});

describe("reports and exports", () => {
    it("filters the tracker by outstanding amounts without changing the ledger", async () => {
        start("/demo/utang");
        fireEvent.click(await screen.findByRole("button", { name: "Filters" }));
        change("Min. ₱", "1000");
        expect(
            screen.getByRole("button", { name: /Ken L\. Borrowed cash/ }),
        ).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: /Juan D\. Dinner/ }),
        ).toBeNull();
        expect(stored().debts).toHaveLength(6);
    });
    it("uses payment dates for period totals even when the original debt is older", () => {
        const state = createDemoState();
        const debt = state.debts.find((d) => d.id === "debt-juan")!;
        debt.date = shiftDate(today(), -60);
        debt.payments = [
            {
                id: "recent",
                amount: 12345,
                method: "Cash",
                date: today(),
                status: "confirmed",
            },
            {
                id: "pending",
                amount: 1000,
                method: "Cash",
                date: today(),
                status: "submitted",
            },
        ];
        state.debts = [debt];
        render(<Reports state={state} onSelect={vi.fn()} />);
        expect(screen.getByText("₱123.45")).toBeTruthy();
        expect(screen.getByText("0 records")).toBeTruthy();
    });
    it("exports quoted CSV with formula protection and payment history", async () => {
        const state = createDemoState();
        state.debts[0].person = '=HYPERLINK("https://example.test")';
        state.debts[0].description = 'Dinner, "shared"';
        const createURL = vi.fn((_blob: Blob) => "blob:qa-export");
        vi.stubGlobal(
            "URL",
            Object.assign(class extends URL {}, {
                createObjectURL: createURL,
                revokeObjectURL: vi.fn(),
            }),
        );
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
            () => {},
        );
        exportRecords([state.debts[0]]);
        const blob = createURL.mock.calls[0][0] as Blob;
        const text = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(blob);
        });
        expect(text).toContain("Payment history");
        expect(text).toContain('"\'=HYPERLINK(""https://example.test"")"');
        expect(text).toContain('"Dinner, ""shared"""');
    });
});
