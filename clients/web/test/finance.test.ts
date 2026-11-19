import { describe, expect, it } from "vitest";
import {
    addBill,
    addDebt,
    addGroup,
    addContributionGoal,
    recordContribution,
    confirmContribution,
    getGoalSummary,
    createDemoState,
    createEmptyState,
    getSummary,
    groupSummary,
    calculateSplit,
    simplifyTransfers,
    parseMoney,
    debtOutstanding,
    debtStatus,
    recordPayment,
    confirmPayment,
    disputePayment,
    cancelDebt,
    archiveDebt,
    updateDebt,
    addReminder,
    cancelReminder,
    markReminderSent,
    markNotificationRead,
} from "../src/finance";
import type { AppState, SplitInput } from "../src/finance";
const date = "2026-11-14";
const empty = () =>
    createEmptyState({
        name: "Joaquin Dela Cruz",
        displayName: "Joaquin",
        email: "joaquin@example.com",
    });
const withDebt = () =>
    addDebt(empty(), {
        id: "loan",
        person: "Juan",
        description: "Dinner",
        amount: 200000,
        direction: "lent",
        date,
        dueDate: "2026-11-20",
    });
const loan = (s: AppState) => s.debts.find((d) => d.id === "loan")!;
const split = (changes: Partial<SplitInput> = {}) =>
    calculateSplit({
        amount: 10000,
        participants: ["You", "Ana"],
        mode: "equal",
        ...changes,
    });
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
describe("money and demo integrity", () => {
    it("uses integer centavos for decimal input", () => {
        expect(parseMoney("₱1,234.56")).toBe(123456);
        expect(parseMoney("0.01")).toBe(1);
        expect(parseMoney("100.5")).toBe(10050);
        for (const x of ["", "-10", "0.001", "abc"])
            expect(() => parseMoney(x)).toThrow();
    });
    it("starts real accounts with no financial activity", () => {
        const state = empty();
        expect(state.debts).toEqual([]);
        expect(state.groups).toEqual([]);
        expect(state.notifications).toEqual([]);
        expect(getSummary(state, date)).toMatchObject({
            receivable: 0,
            payable: 0,
            net: 0,
        });
    });
    it("reconciles the complete demo and counts group debt once", () => {
        const state = createDemoState(date);
        expect(getSummary(state, date)).toMatchObject({
            receivable: 345000,
            payable: 85000,
            net: 260000,
            peopleOwe: 4,
            peopleOwed: 2,
            groupExpenses: 520000,
            groupCount: 3,
        });
        expect(state.debts.find((d) => d.person === "Ken L.")?.amount).toBe(
            200000,
        );
        expect(state.debts.some((d) => d.payments.length > 0)).toBe(true);
    });
    it("computes overdue from the actual due date", () => {
        expect(debtStatus(loan(withDebt()), date)).toBe("unpaid");
        expect(debtStatus(loan(withDebt()), "2026-11-20")).toBe("unpaid");
        expect(debtStatus(loan(withDebt()), "2026-11-21")).toBe("overdue");
    });
});
describe("exact splits", () => {
    it("splits the required five-person dinner", () => {
        const result = split({
            amount: 150000,
            participants: ["You", "Juan", "Maria", "Ana", "Pedro"],
        });
        expect(Object.values(result.shares)).toEqual([
            30000, 30000, 30000, 30000, 30000,
        ]);
        expect(result.balances.You).toBe(120000);
    });
    it("distributes indivisible centavos deterministically", () => {
        expect(
            split({ amount: 100, participants: ["You", "Ana", "Miguel"] })
                .shares,
        ).toEqual({ You: 34, Ana: 33, Miguel: 33 });
        for (const count of [2, 3, 7, 13])
            for (const amount of [1, 2, 3, 99, 101, 1001]) {
                const result = split({
                    amount,
                    participants: Array.from(
                        { length: count },
                        (_, i) => `Person ${i}`,
                    ),
                });
                expect(sum(Object.values(result.shares))).toBe(amount);
                expect(sum(Object.values(result.balances))).toBe(0);
                expect(
                    Math.max(...Object.values(result.shares)) -
                        Math.min(...Object.values(result.shares)),
                ).toBeLessThanOrEqual(1);
            }
    });
    it("applies adjustments to custom shares proportionally", () => {
        expect(
            split({
                mode: "custom",
                customAmounts: { You: 6000, Ana: 4000 },
                fee: 501,
                discount: 201,
            }).shares,
        ).toEqual({ You: 6180, Ana: 4120 });
    });
    it("preserves a percentage split and its rounding remainder", () => {
        expect(
            split({
                amount: 10001,
                participants: ["You", "Ana", "Miguel"],
                mode: "percentage",
                percentages: { You: 50, Ana: 30, Miguel: 20 },
            }).shares,
        ).toEqual({ You: 5001, Ana: 3000, Miguel: 2000 });
    });
    it("assigns item cents only to the people sharing those items", () => {
        expect(
            split({
                amount: 3,
                participants: ["You", "Ana", "Miguel"],
                mode: "itemized",
                items: [
                    { name: "Ana", amount: 1, participants: ["Ana"] },
                    { name: "Miguel", amount: 1, participants: ["Miguel"] },
                    {
                        name: "Shared",
                        amount: 1,
                        participants: ["Ana", "Miguel"],
                    },
                ],
            }).shares,
        ).toEqual({ You: 0, Ana: 2, Miguel: 1 });
    });
    it("reconciles itemized adjustments", () => {
        const result = split({
            amount: 1500,
            mode: "itemized",
            fee: 150,
            discount: 50,
            items: [
                { name: "Pizza", amount: 1001, participants: ["You", "Ana"] },
                { name: "Drink", amount: 499, participants: ["Ana"] },
            ],
        });
        expect(result.total).toBe(1600);
        expect(result.shares).toEqual({ You: 534, Ana: 1066 });
    });
    it("nets multiple payers without changing any balance", () => {
        const result = split({
            amount: 30000,
            participants: ["You", "Ana", "Miguel"],
            payers: [
                { person: "You", amount: 18000 },
                { person: "Ana", amount: 12000 },
            ],
        });
        expect(result.balances).toEqual({
            You: 8000,
            Ana: 2000,
            Miguel: -10000,
        });
        expect(result.transfers).toEqual([
            { from: "Miguel", to: "You", amount: 8000 },
            { from: "Miguel", to: "Ana", amount: 2000 },
        ]);
    });
    it.each<Partial<SplitInput>>([
        { amount: 1.5 },
        { participants: ["You", " you "] },
        { mode: "custom", customAmounts: { You: 100, Ana: 100 } },
        { mode: "percentage", percentages: { You: 50, Ana: 40 } },
        { mode: "percentage", percentages: { You: -1, Ana: 101 } },
        { fee: -1 },
        { discount: 10001 },
        { payers: [{ person: "You", amount: 99 }] },
        { payers: [{ person: "Stranger", amount: 10000 }] },
        {
            mode: "itemized",
            items: [{ name: "Food", amount: 100, participants: ["You"] }],
        },
        {
            mode: "itemized",
            items: [
                { name: "Food", amount: 10000, participants: ["Stranger"] },
            ],
        },
    ])("rejects an invalid split (%j)", (input) =>
        expect(() => split(input)).toThrow(),
    );
    it("simplifies while preserving everyone’s net position", () => {
        const balances = { You: 5000, Ana: 3000, Miguel: -2000, Juan: -6000 },
            next: Record<string, number> = { ...balances };
        for (const t of simplifyTransfers(balances)) {
            next[t.from] += t.amount;
            next[t.to] -= t.amount;
        }
        expect(Object.values(next)).toEqual([0, 0, 0, 0]);
        expect(balances.You).toBe(5000);
        expect(() => simplifyTransfers({ You: 100, Ana: -99 })).toThrow();
    });
});
describe("payments and preserved history", () => {
    it("keeps another participant with the owner’s display name separate from You", () => {
        const state = addBill(empty(), {
            title: "Dinner",
            amount: 10000,
            participants: ["You", "Joaquin"],
            mode: "equal",
        });
        expect(state.debts).toHaveLength(1);
        expect(state.debts[0].person).toBe("Joaquin");
        expect(state.debts[0].amount).toBe(5000);
    });
    it("keeps calculated bill obligations and paid directions consistent with their history", () => {
        const state = addBill(empty(), {
            title: "Dinner",
            amount: 10000,
            participants: ["You", "Ana"],
            mode: "equal",
        });
        expect(() =>
            updateDebt(state, state.debts[0].id, { amount: 5001 }),
        ).toThrow();
        expect(() =>
            addDebt(empty(), {
                person: "Ana",
                description: "Loan",
                amount: 100,
                direction: "lent",
                archived: true,
            }),
        ).toThrow();
        const paid = recordPayment(withDebt(), "loan", {
            amount: 50000,
            method: "Cash",
            date,
        });
        expect(() =>
            updateDebt(paid, "loan", { direction: "borrowed" }),
        ).toThrow();
    });
    it("completes the 2000 → 1500 → settled journey immutably", () => {
        const initial = withDebt(),
            partial = recordPayment(initial, "loan", {
                id: "partial",
                amount: 50000,
                method: "Cash",
                date,
            });
        expect(debtOutstanding(loan(partial))).toBe(150000);
        expect(debtStatus(loan(partial), date)).toBe("partial");
        const paid = recordPayment(partial, "loan", {
            id: "final",
            amount: 150000,
            method: "GCash",
            date,
        });
        expect(debtStatus(loan(paid), date)).toBe("paid");
        expect(loan(paid).payments).toHaveLength(2);
        expect(initial.debts[0].payments).toEqual([]);
        expect(getSummary(paid, date).receivable).toBe(0);
    });
    it("keeps submitted evidence out of balances until confirmation", () => {
        const pending = recordPayment(
            withDebt(),
            "loan",
            { id: "pending", amount: 50000, method: "GCash", date },
            "submit",
        );
        expect(debtOutstanding(loan(pending))).toBe(200000);
        expect(() =>
            recordPayment(pending, "loan", {
                amount: 150001,
                method: "Cash",
                date,
            }),
        ).toThrow();
        const confirmed = confirmPayment(pending, "loan", "pending");
        expect(debtOutstanding(loan(confirmed))).toBe(150000);
        expect(() => confirmPayment(confirmed, "loan", "pending")).toThrow();
        expect(loan(pending).payments[0].status).toBe("submitted");
    });
    it("rejects duplicate IDs/references, zero amounts, and overpayments", () => {
        const state = recordPayment(withDebt(), "loan", {
            id: "p",
            amount: 50000,
            method: "GCash",
            date,
            reference: "TX-ABC",
        });
        for (const input of [
            { id: "p", amount: 1 },
            { reference: " tx-abc ", amount: 1 },
            { amount: 0 },
            { amount: 150001 },
        ])
            expect(() =>
                recordPayment(state, "loan", {
                    ...input,
                    method: "Cash",
                    date,
                }),
            ).toThrow();
    });
    it("disputes evidence without reducing a balance", () => {
        const pending = recordPayment(
            withDebt(),
            "loan",
            { id: "p", amount: 50000, method: "GCash", date },
            "submit",
        );
        const disputed = disputePayment(pending, "loan", "p");
        expect(debtOutstanding(loan(disputed))).toBe(200000);
        expect(() => confirmPayment(disputed, "loan", "p")).toThrow();
    });
    it("preserves payments on cancellation and archival", () => {
        const partial = recordPayment(withDebt(), "loan", {
            amount: 50000,
            method: "Cash",
            date,
        });
        expect(() => archiveDebt(partial, "loan")).toThrow();
        expect(() => updateDebt(partial, "loan", { amount: 49999 })).toThrow();
        const cancelled = cancelDebt(partial, "loan");
        expect(debtOutstanding(loan(cancelled))).toBe(0);
        expect(loan(archiveDebt(cancelled, "loan")).payments).toHaveLength(1);
        expect(() =>
            recordPayment(cancelled, "loan", {
                amount: 1,
                method: "Cash",
                date,
            }),
        ).toThrow();
    });
    it("blocks cancellation with unresolved submissions", () => {
        const s = recordPayment(
            withDebt(),
            "loan",
            { amount: 1, method: "Cash", date },
            "submit",
        );
        expect(() => cancelDebt(s, "loan")).toThrow();
    });
});
describe("groups and supporting records", () => {
    it("adds a bill’s user obligations once", () => {
        const grouped = addGroup(empty(), {
            id: "trip",
            name: "Trip",
            category: "Travel",
            description: "",
            members: ["You", "Ana", "Miguel"],
        });
        const s = addBill(grouped, {
            id: "hotel",
            title: "Hotel",
            groupId: "trip",
            date,
            amount: 12000,
            mode: "equal",
            participants: ["You", "Ana", "Miguel"],
        });
        expect(s.debts).toHaveLength(2);
        expect(getSummary(s, date)).toMatchObject({
            receivable: 8000,
            payable: 0,
            groupExpenses: 12000,
            groupBalance: 8000,
        });
        expect(groupSummary(s, "trip").expenseTotal).toBe(12000);
    });
    it("keeps contribution pledges separate from received money", () => {
        let s = addGroup(empty(), {
            id: "trip",
            name: "Trip",
            category: "Travel",
            description: "",
            members: ["You", "Ana"],
        });
        s = addContributionGoal(s, "trip", {
            id: "goal",
            title: "Beach",
            target: 10000,
        });
        s = recordContribution(s, "trip", "goal", {
            id: "received",
            person: "You",
            amount: 2500,
            date,
            status: "confirmed",
        });
        s = recordContribution(s, "trip", "goal", {
            id: "pledge",
            person: "Ana",
            amount: 5000,
            date,
            status: "pledged",
        });
        expect(getGoalSummary(s.groups[0].goals[0])).toMatchObject({
            confirmed: 2500,
            pledged: 5000,
            remaining: 7500,
        });
        s = confirmContribution(s, "trip", "goal", "pledge");
        expect(getGoalSummary(s.groups[0].goals[0]).confirmed).toBe(7500);
        expect(getSummary(s, date).net).toBe(0);
        expect(() =>
            confirmContribution(s, "trip", "goal", "pledge"),
        ).toThrow();
    });
    it("moves reminders through explicit manual states", () => {
        const scheduled = addReminder(withDebt(), {
            id: "r",
            debtId: "loan",
            person: "Juan",
            title: "Dinner",
            date: "2026-11-20",
            channel: "in-app",
        });
        expect(scheduled.reminders[0].status).toBe("scheduled");
        const sent = markReminderSent(scheduled, "r");
        expect(sent.reminders[0].status).toBe("sent");
        expect(() => markReminderSent(sent, "r")).toThrow();
        expect(cancelReminder(scheduled, "r").reminders[0].status).toBe(
            "cancelled",
        );
    });
    it("marks real event notifications read immutably", () => {
        const s = recordPayment(withDebt(), "loan", {
            amount: 1000,
            method: "Cash",
            date,
        });
        expect(s.notifications[0].read).toBe(false);
        expect(markNotificationRead(s).notifications[0].read).toBe(true);
        expect(s.notifications[0].read).toBe(false);
    });
});
