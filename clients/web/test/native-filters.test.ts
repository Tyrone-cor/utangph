import { expect, it } from "vitest";
import { addDebt, createEmptyState, recordPayment } from "../../shared/finance";
import {
    emptyFilters,
    filterError,
    filterLedger,
    recordsCsv,
    reportRange,
} from "../../mobile/src/filters";
const initial = addDebt(
    addDebt(
        createEmptyState({
            name: "Ana",
            displayName: "Ana",
            email: "a@example.test",
        }),
        {
            id: "bea",
            person: "Bea",
            description: "Lunch",
            amount: 10000,
            direction: "lent",
            date: "2026-10-01",
            dueDate: "2026-11-01",
        },
    ),
    {
        id: "carlos",
        person: "Carlos",
        description: "Trip",
        amount: 50000,
        direction: "borrowed",
        date: "2026-11-01",
    },
);
const state = recordPayment(initial, "bea", {
    amount: 2000,
    method: "GCash",
    date: "2026-11-02",
    reference: "GCASH-8427",
});

it("combines partial payments, due dates, amounts, directions, and ordering", () => {
    const archived = state.debts.map(d => d.id === "bea" ? { ...d, archived: true } : d);
    expect(filterLedger(archived,"","archived","all",{ ...emptyFilters, archived: true }).map(d => d.id)).toEqual(["bea"]);
    expect(
        filterLedger(state.debts, "", "partial", "all", emptyFilters).map(
            (d) => d.id,
        ),
    ).toEqual(["bea"]);
    expect(
        filterLedger(state.debts, "", "all", "borrowed", emptyFilters).map(
            (d) => d.id,
        ),
    ).toEqual(["carlos"]);
    expect(
        filterLedger(state.debts, "", "all", "all", {
            ...emptyFilters,
            min: "80",
            max: "80",
            due: "2026-11-01",
        }).map((d) => d.id),
    ).toEqual(["bea"]);
    expect(
        filterLedger(state.debts, "", "all", "all", {
            ...emptyFilters,
            sort: "amount",
        }).map((d) => d.id),
    ).toEqual(["carlos", "bea"]);
    expect(
        filterLedger(state.debts, "", "all", "all", {
            ...emptyFilters,
            sort: "oldest",
        }).map((d) => d.id),
    ).toEqual(["bea", "carlos"]);
    expect(
        filterLedger(state.debts, "trip", "all", "all", {
            ...emptyFilters,
            from: "2026-11-01",
            to: "2026-11-30",
        }).map((d) => d.id),
    ).toEqual(["carlos"]);
});
it("validates real calendar dates and filter bounds", () => {
    expect(filterError({ ...emptyFilters, from: "2026-02-30" })).toContain(
        "valid dates",
    );
    expect(
        filterError({ ...emptyFilters, from: "2026-11-20", to: "2026-10-01" }),
    ).toContain("on or before");
    expect(filterError({ ...emptyFilters, min: "-1" })).toContain(
        "positive amounts",
    );
    expect(filterError({ ...emptyFilters, min: "20", max: "10" })).toContain(
        "Minimum",
    );
});
it("handles report ranges across year boundaries and includes complete CSV payment history", () => {
    expect(reportRange("last-month", "2026-01-20", "", "")).toEqual({
        from: "2025-12-01",
        to: "2025-12-31",
    });
    expect(reportRange("quarter", "2026-01-20", "", "")).toEqual({
        from: "2025-11-01",
        to: "2026-01-20",
    });
    expect(
        reportRange("custom", "2026-11-20", "2025-01-01", "2025-02-01"),
    ).toEqual({ from: "2025-01-01", to: "2025-02-01" });
    const csv = recordsCsv([
        {
            ...state.debts.find((d) => d.id === "bea")!,
            person: "=SUM(1,2)",
            description: 'Lunch, "thanks"',
        },
    ]);
    expect(csv).toContain("Payment history");
    expect(csv).toContain("GCASH-8427");
    expect(csv).toContain('"\'=SUM(1,2)"');
    expect(csv).toContain('"Lunch, ""thanks"""');
    expect(csv).toContain("80.00");
});
