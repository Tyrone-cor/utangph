import type { Debt } from "../../shared/finance";
import {
    confirmedTotal,
    debtOutstanding,
    debtStatus,
} from "../../shared/finance";

export const emptyFilters = {
    from: "",
    to: "",
    due: "",
    min: "",
    max: "",
    archived: false,
    sort: "newest",
};
export type LedgerFilters = typeof emptyFilters;
export function validFilterDate(date: string) {
    if (!date) return true;
    const parsed = new Date(`${date}T00:00:00Z`);
    return (
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number.isFinite(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
    );
}
export function filterError(f: LedgerFilters) {
    if (![f.from, f.to, f.due].every(validFilterDate))
        return "Use valid dates in YYYY-MM-DD format.";
    if (f.from && f.to && f.from > f.to)
        return "From must be on or before Until.";
    if (
        [f.min, f.max].some(
            (v) =>
                v &&
                (!/^\d+(\.\d{1,2})?$/.test(v) || !Number.isFinite(Number(v))),
        )
    )
        return "Use positive amounts with up to two decimal places.";
    if (f.min && f.max && Number(f.min) > Number(f.max))
        return "Minimum balance must not exceed maximum balance.";
    return "";
}
export function filterLedger(
    debts: Debt[],
    query: string,
    status: string,
    direction: string,
    f: LedgerFilters,
) {
    return debts
        .filter(
            (d) =>
                (status === "archived" ? !!d.archived : f.archived || !d.archived) &&
                (direction === "all" ||
                    (d.direction === direction && debtOutstanding(d) > 0)) &&
                (status === "all" ||
                    status === "archived" ||
                    (status === "shared" && !!d.shared) ||
                    (status === "partial" &&
                        confirmedTotal(d) > 0 &&
                        debtOutstanding(d) > 0) ||
                    debtStatus(d) === status) &&
                `${d.person} ${d.description}`
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()) &&
                (!f.from || d.date >= f.from) &&
                (!f.to || d.date <= f.to) &&
                (!f.due || (!!d.dueDate && d.dueDate <= f.due)) &&
                (!f.min ||
                    debtOutstanding(d) >= Math.round(Number(f.min) * 100)) &&
                (!f.max ||
                    debtOutstanding(d) <= Math.round(Number(f.max) * 100)),
        )
        .sort((a, b) =>
            f.sort === "name"
                ? a.person.localeCompare(b.person)
                : f.sort === "amount"
                  ? debtOutstanding(b) - debtOutstanding(a)
                  : f.sort === "oldest"
                    ? a.date.localeCompare(b.date)
                    : b.date.localeCompare(a.date),
        );
}
export function reportRange(
    period: string,
    now: string,
    from: string,
    to: string,
) {
    const year = Number(now.slice(0, 4)),
        month = Number(now.slice(5, 7));
    const date = (y: number, m: number, d: number) =>
        new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
    return {
        from:
            period === "month"
                ? `${now.slice(0, 7)}-01`
                : period === "year"
                  ? `${year}-01-01`
                  : period === "last-month"
                    ? date(year, month - 2, 1)
                    : period === "quarter"
                      ? date(year, month - 3, 1)
                      : period === "custom"
                        ? from
                        : "",
        to:
            period === "last-month"
                ? date(year, month - 1, 0)
                : period === "custom"
                  ? to
                  : now,
    };
}
export function recordsCsv(debts: Debt[]) {
    const cell = (value: string) =>
        `"${value.replace(/^[\s]*[=+@\-]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [
        [
            "Date",
            "Person",
            "Description",
            "Direction",
            "Original PHP",
            "Outstanding PHP",
            "Status",
            "Due date",
            "Payment history (date | method | amount PHP | status | reference)",
        ],
        ...debts.map((d) => [
            d.date,
            d.person,
            d.description,
            d.direction,
            (d.amount / 100).toFixed(2),
            (debtOutstanding(d) / 100).toFixed(2),
            debtStatus(d),
            d.dueDate ?? "",
            d.payments
                .map(
                    (p) =>
                        `${p.date} | ${p.method} | ${(p.amount / 100).toFixed(2)} | ${p.status} | ${p.reference ?? ""}`,
                )
                .join("; "),
        ]),
    ];
    return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
