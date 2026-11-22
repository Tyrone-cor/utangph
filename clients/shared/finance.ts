// Every amount is an integer number of Philippine centavos.
export type DebtStatus =
    "private" | "pending" | "acknowledged" | "disputed" | "cancelled";
export type PaymentStatus = "confirmed" | "submitted" | "disputed";
export type SplitMode =
    "equal" | "custom" | "percentage" | "percent" | "itemized";
export interface Attachment {
    name: string;
    data: string;
}
export interface Payment {
    id: string;
    amount: number;
    method: string;
    date: string;
    reference?: string;
    status: PaymentStatus;
    recordedBy?: string;
    attachment?: Attachment;
}
export interface Debt {
    shared?: { id: string; outstanding: number };
    id: string;
    person: string;
    description: string;
    amount: number;
    direction: "lent" | "borrowed";
    date: string;
    dueDate?: string;
    groupId?: string;
    billId?: string;
    notes?: string;
    avatar?: string;
    status: DebtStatus;
    payments: Payment[];
    archived?: boolean;
    attachment?: Attachment;
    history?: { date: string; message: string }[];
}
export interface Contribution {
    id: string;
    person: string;
    amount: number;
    date: string;
    status: "pledged" | "confirmed";
    reference?: string;
}
export interface ContributionGoal {
    id: string;
    title: string;
    target: number;
    deadline?: string;
    contributions: Contribution[];
}
export interface Group {
    id: string;
    name: string;
    category: string;
    description: string;
    members: string[];
    image?: string;
    goals: ContributionGoal[];
}
export interface BillItem {
    id?: string;
    name: string;
    amount: number;
    participants: string[];
}
export interface Payer {
    person: string;
    amount: number;
}
export interface Transfer {
    from: string;
    to: string;
    amount: number;
}
export interface SplitInput {
    amount: number;
    participants: string[];
    mode: SplitMode;
    customAmounts?: Record<string, number>;
    percentages?: Record<string, number>;
    items?: BillItem[];
    fee?: number;
    discount?: number;
    payers?: Payer[];
}
export interface SplitResult {
    total: number;
    shares: Record<string, number>;
    paid: Record<string, number>;
    balances: Record<string, number>;
    transfers: Transfer[];
}
export interface Bill extends SplitInput {
    id: string;
    title: string;
    date: string;
    groupId?: string;
    notes?: string;
    result: SplitResult;
    attachment?: Attachment;
}
export interface Reminder {
    id: string;
    serverId?: string;
    revision?: number;
    scheduledAt?: string;
    availableAt?: string;
    timezone?: string;
    cancelReason?: string;
    debtId?: string;
    person: string;
    title: string;
    message?: string;
    date: string;
    status: "scheduled" | "sent" | "cancelled";
    channel: "in-app" | "email" | "sms";
    sentAt?: string;
    account?: {
        recipientId: string;
        sharedDebtId: string;
        requestId: string;
        notificationId?: string;
    };
}
export interface Notification {
    id: string;
    title: string;
    message: string;
    date: string;
    read: boolean;
    type: "debt" | "payment" | "group" | "reminder" | "system";
    debtId?: string;
    groupId?: string;
    context?: string;
}
export interface PaymentAccount {
    type: string;
    name?: string;
    account?: string;
    qr?: string;
}
export interface Profile {
    name: string;
    displayName: string;
    email: string;
    mobile?: string;
    avatar?: string | null;
    paymentMethods?: PaymentAccount[];
    preferences?: Record<string, string | boolean | number | undefined>;
}
export interface AppState {
    version: 1;
    profile: Profile;
    debts: Debt[];
    groups: Group[];
    bills: Bill[];
    reminders: Reminder[];
    notifications: Notification[];
}
export type NewDebt = Omit<Debt, "id" | "payments" | "status" | "date"> & {
    id?: string;
    status?: DebtStatus;
    date?: string;
};
export type NewPayment = Omit<Payment, "id" | "status" | "date"> & {
    id?: string;
    status?: PaymentStatus;
    date?: string;
};
export type NewGroup = Omit<Group, "id" | "goals"> & {
    id?: string;
    goals?: ContributionGoal[];
};
export type NewBill = Omit<Bill, "id" | "result" | "date"> & {
    id?: string;
    date?: string;
};
export type NewReminder = Omit<Reminder, "id" | "status"> & { id?: string };
export class FinanceError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "FinanceError";
    }
}
function ensure(condition: unknown, message: string): asserts condition {
    if (!condition) throw new FinanceError(message);
}
function cents(value: number, label = "Amount", positive = false): number {
    ensure(
        Number.isSafeInteger(value) &&
            value <= 100000000000 &&
            (positive ? value > 0 : value >= 0),
        `${label} must be ${positive ? "positive" : "zero or greater"} and have at most two decimal places.`,
    );
    return value;
}
function text(value: string, label: string) {
    ensure(
        typeof value === "string" &&
            value.trim().length > 0 &&
            value.trim().length <= 2000,
        `${label} is required (maximum 2,000 characters).`,
    );
    return value.trim();
}
function validDate(value: string) {
    const d = new Date(`${value}T00:00:00Z`);
    ensure(
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
            Number.isFinite(d.getTime()) &&
            d.toISOString().slice(0, 10) === value,
        "Use a valid date.",
    );
    return value;
}
let randomUUID: () => string = () => globalThis.crypto.randomUUID();

// Native entry points supply the platform's cryptographically secure UUID source.
export function configureFinanceIds(generator: () => string) {
    randomUUID = generator;
}
export function uid(prefix = "record") {
    return `${prefix}-${randomUUID()}`;
}
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const normalized = (value: string) => value.trim().toLocaleLowerCase();
export function today() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}
export function shiftDate(value: string, days: number) {
    const d = new Date(`${validDate(value)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
export function formatMoney(amount: number) {
    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(amount / 100);
}
export const money = formatMoney;
export function formatDate(value?: string) {
    if (!value) return "No due date";
    const d = new Date(value.length === 10 ? `${value}T04:00:00Z` : value);
    return Number.isFinite(d.getTime())
        ? new Intl.DateTimeFormat("en-PH", {
              timeZone: "Asia/Manila",
              month: "short",
              day: "numeric",
              year: "numeric",
          }).format(d)
        : "Invalid date";
}
export function parseMoney(value: string) {
    const clean = value.trim().replace(/[₱,\s]/g, "");
    ensure(
        /^\d+(?:\.\d{0,2})?$/.test(clean),
        "Enter an amount with up to two decimal places.",
    );
    const [whole, fraction = ""] = clean.split(".");
    return cents(Number(whole) * 100 + Number(fraction.padEnd(2, "0")));
}
export function confirmedTotal(debt: Debt) {
    return sum(
        debt.payments
            .filter((p) => p.status === "confirmed")
            .map((p) => p.amount),
    );
}
export const paymentTotal = confirmedTotal;
export function submittedTotal(debt: Debt) {
    return sum(
        debt.payments
            .filter((p) => p.status === "submitted")
            .map((p) => p.amount),
    );
}
export function debtOutstanding(debt: Debt) {
    if (debt.shared) return debt.shared.outstanding;
    return debt.status === "cancelled"
        ? 0
        : Math.max(0, debt.amount - confirmedTotal(debt));
}
export const amountDue = debtOutstanding;
export function isOverdue(debt: Debt, asOf = today()) {
    return Boolean(
        debt.dueDate && debt.dueDate < asOf && debtOutstanding(debt) > 0,
    );
}
export function debtStatus(
    debt: Debt,
    asOf = today(),
):
    | "cancelled"
    | "paid"
    | "disputed"
    | "pending"
    | "overdue"
    | "partial"
    | "unpaid" {
    if (debt.status === "cancelled") return "cancelled";
    if (debt.shared && debt.status === "pending") return "pending";
    if (debtOutstanding(debt) === 0) return "paid";
    if (debt.status === "disputed") return "disputed";
    if (submittedTotal(debt) > 0 || debt.status === "pending") return "pending";
    if (isOverdue(debt, asOf)) return "overdue";
    return confirmedTotal(debt) > 0 ? "partial" : "unpaid";
}
export const getDebtStatus = debtStatus;
export function getSummary(state: AppState, asOf = today()) {
    const receivables = state.debts.filter(
            (d) => d.direction === "lent" && debtOutstanding(d) > 0,
        ),
        payables = state.debts.filter(
            (d) => d.direction === "borrowed" && debtOutstanding(d) > 0,
        );
    const receivable = sum(receivables.map(debtOutstanding)),
        payable = sum(payables.map(debtOutstanding));
    return {
        receivable,
        payable,
        net: receivable - payable,
        peopleOwe: new Set(receivables.map((d) => normalized(d.person))).size,
        peopleOwed: new Set(payables.map((d) => normalized(d.person))).size,
        groupCount: state.groups.length,
        groupExpenses: sum(
            state.bills.filter((b) => b.groupId).map((b) => b.result.total),
        ),
        groupBalance: sum(
            state.debts
                .filter((d) => d.groupId)
                .map(
                    (d) =>
                        debtOutstanding(d) * (d.direction === "lent" ? 1 : -1),
                ),
        ),
        overdue: state.debts.filter((d) => isOverdue(d, asOf)).length,
        pendingPayments: sum(state.debts.map(submittedTotal)),
    };
}
export const summary = getSummary;
export function getGoalSummary(goal: ContributionGoal) {
    const confirmed = sum(
            goal.contributions
                .filter((c) => c.status === "confirmed")
                .map((c) => c.amount),
        ),
        pledged = sum(
            goal.contributions
                .filter((c) => c.status === "pledged")
                .map((c) => c.amount),
        );
    return {
        confirmed,
        pledged,
        committed: confirmed + pledged,
        remaining: Math.max(0, goal.target - confirmed),
        progress: Math.min(100, (confirmed / goal.target) * 100),
    };
}
export function groupSummary(state: AppState, groupId: string) {
    const debts = state.debts.filter((d) => d.groupId === groupId);
    const receivable = sum(
            debts.filter((d) => d.direction === "lent").map(debtOutstanding),
        ),
        payable = sum(
            debts
                .filter((d) => d.direction === "borrowed")
                .map(debtOutstanding),
        );
    return {
        receivable,
        payable,
        net: receivable - payable,
        expenseTotal: sum(
            state.bills
                .filter((b) => b.groupId === groupId)
                .map((b) => b.result.total),
        ),
    };
}
function allocate(total: number, weights: number[]) {
    cents(total);
    ensure(
        weights.length > 0 &&
            weights.every((w) => Number.isFinite(w) && w >= 0),
        "Invalid split weights.",
    );
    const effective = weights.some((w) => w > 0)
            ? weights
            : weights.map(() => 1),
        weightTotal = sum(effective);
    const raw = effective.map((w) => (total * w) / weightTotal),
        result = raw.map(Math.floor);
    let remainder = total - sum(result);
    const order = raw
        .map((v, i) => ({ i, f: v - result[i] }))
        .sort((a, b) => b.f - a.f || a.i - b.i);
    for (let i = 0; remainder > 0; i++, remainder--)
        result[order[i % order.length].i]++;
    ensure(sum(result) === total, "Split could not be reconciled.");
    return result;
}
export function simplifyTransfers(
    balances: Record<string, number>,
): Transfer[] {
    const entries = Object.entries(balances);
    ensure(
        entries.every(([, a]) => Number.isSafeInteger(a)) &&
            sum(entries.map(([, a]) => a)) === 0,
        "Balances must add up to zero in integer centavos.",
    );
    const creditors = entries
            .filter(([, a]) => a > 0)
            .map(([person, amount]) => ({ person, amount })),
        debtors = entries
            .filter(([, a]) => a < 0)
            .map(([person, a]) => ({ person, amount: -a })),
        result: Transfer[] = [];
    let c = 0,
        d = 0;
    while (c < creditors.length && d < debtors.length) {
        const amount = Math.min(creditors[c].amount, debtors[d].amount);
        result.push({
            from: debtors[d].person,
            to: creditors[c].person,
            amount,
        });
        creditors[c].amount -= amount;
        debtors[d].amount -= amount;
        if (creditors[c].amount === 0) c++;
        if (debtors[d].amount === 0) d++;
    }
    return result;
}
export function calculateSplit(input: SplitInput): SplitResult {
    const amount = cents(input.amount, "Bill amount"),
        fee = cents(input.fee ?? 0, "Fee"),
        discount = cents(input.discount ?? 0, "Discount"),
        total = cents(amount + fee - discount, "Total after adjustments");
    const participants = input.participants.map((p) => text(p, "Participant"));
    ensure(
        participants.length > 0 && participants.length <= 50,
        "Add between 1 and 50 participants.",
    );
    ensure(
        new Set(participants.map(normalized)).size === participants.length,
        "Each participant must be unique.",
    );
    let weights: number[];
    if (input.mode === "equal") weights = participants.map(() => 1);
    else if (input.mode === "custom") {
        weights = participants.map((p) =>
            cents(input.customAmounts?.[p] ?? 0, `${p}'s share`),
        );
        ensure(
            sum(weights) === amount,
            "Custom shares must equal the bill amount before fees and discount.",
        );
    } else if (input.mode === "percentage" || input.mode === "percent") {
        weights = participants.map((p) => input.percentages?.[p] ?? 0);
        ensure(
            weights.every((v) => Number.isFinite(v) && v >= 0) &&
                Math.abs(sum(weights) - 100) < 0.000001,
            "Percentages must add up to 100%.",
        );
    } else {
        ensure(input.mode === "itemized", "Choose a valid split method.");
        const items = input.items ?? [];
        ensure(items.length > 0, "Add at least one item.");
        ensure(
            sum(items.map((i) => cents(i.amount, "Item amount"))) === amount,
            "Item amounts must equal the bill amount.",
        );
        weights = participants.map(() => 0);
        for (const item of items) {
            text(item.name, "Item name");
            ensure(
                item.participants.length > 0 &&
                    new Set(item.participants).size ===
                        item.participants.length &&
                    item.participants.every((p) => participants.includes(p)),
                "Assign every item to valid, unique participants.",
            );
            const shares = allocate(
                item.amount,
                item.participants.map(() => 1),
            );
            item.participants.forEach(
                (p, i) => (weights[participants.indexOf(p)] += shares[i]),
            );
        }
    }
    const allocations = allocate(total, weights),
        shares = Object.fromEntries(
            participants.map((p, i) => [p, allocations[i]]),
        ),
        paid = Object.fromEntries(participants.map((p) => [p, 0]));
    const payers = input.payers ?? [{ person: participants[0], amount: total }];
    ensure(payers.length > 0, "Add at least one payer.");
    for (const payer of payers) {
        ensure(
            participants.includes(payer.person),
            "Every payer must be a participant.",
        );
        paid[payer.person] += cents(payer.amount, "Paid amount");
    }
    ensure(
        sum(Object.values(paid)) === total,
        "Payer amounts must equal the adjusted total.",
    );
    const balances = Object.fromEntries(
        participants.map((p) => [p, paid[p] - shares[p]]),
    );
    return {
        total,
        shares,
        paid,
        balances,
        transfers: simplifyTransfers(balances),
    };
}
export const splitBill = calculateSplit;
function findDebt(state: AppState, id: string) {
    const debt = state.debts.find((d) => d.id === id);
    ensure(debt, "Debt not found.");
    return debt;
}
function replaceDebt(state: AppState, debt: Debt): AppState {
    return {
        ...state,
        debts: state.debts.map((d) => (d.id === debt.id ? debt : d)),
    };
}
export function notify(
    state: AppState,
    input: Omit<Notification, "id" | "date" | "read">,
): AppState {
    return {
        ...state,
        notifications: [
            {
                ...input,
                id: uid("notification"),
                date: new Date().toISOString(),
                read: false,
            },
            ...state.notifications,
        ].slice(0, 200),
    };
}
function checkGroup(state: AppState, groupId?: string) {
    if (groupId)
        ensure(
            state.groups.some((g) => g.id === groupId),
            "Group not found.",
        );
}
export function addDebt(state: AppState, input: NewDebt): AppState {
    const debt: Debt = {
        ...input,
        id: input.id ?? uid("debt"),
        person: text(input.person, "Person"),
        description: text(input.description, "Description"),
        amount: cents(input.amount, "Debt amount", true),
        date: validDate(input.date ?? today()),
        status: input.status ?? "private",
        payments: [],
    };
    ensure(
        ["lent", "borrowed"].includes(debt.direction),
        "Choose lent or borrowed.",
    );
    ensure(
        !state.debts.some((d) => d.id === debt.id),
        "This debt already exists.",
    );
    ensure(!debt.archived, "A new outstanding debt cannot be archived.");
    if (debt.dueDate)
        ensure(
            validDate(debt.dueDate) >= debt.date,
            "Due date cannot precede the transaction.",
        );
    checkGroup(state, debt.groupId);
    return notify(
        { ...state, debts: [debt, ...state.debts] },
        {
            type: "debt",
            title: "Utang added to your tracker",
            message: `${debt.person} · ${money(debt.amount)} · ${debt.description}`,
            debtId: debt.id,
        },
    );
}
export function updateDebt(
    state: AppState,
    id: string,
    changes: Partial<Omit<Debt, "id" | "payments">>,
): AppState {
    const previous = findDebt(state, id),
        debt = { ...previous, ...changes, id, payments: previous.payments };
    ensure(
        !previous.payments.length || debt.direction === previous.direction,
        "The direction cannot change after payments have been recorded.",
    );
    ensure(
        !previous.billId ||
            (debt.amount === previous.amount &&
                debt.person === previous.person &&
                debt.direction === previous.direction &&
                debt.groupId === previous.groupId &&
                debt.billId === previous.billId),
        "This balance was calculated from a bill. You can update its notes or due date; cancel and replace the bill to correct its shares.",
    );
    text(debt.person, "Person");
    text(debt.description, "Description");
    cents(debt.amount, "Debt amount", true);
    validDate(debt.date);
    ensure(
        debt.amount >= confirmedTotal(debt) + submittedTotal(debt),
        "Amount cannot be below recorded payments.",
    );
    if (debt.dueDate)
        ensure(
            validDate(debt.dueDate) >= debt.date,
            "Due date cannot precede the transaction.",
        );
    if (debt.status === "cancelled")
        ensure(
            submittedTotal(debt) === 0,
            "Resolve submitted payments before cancelling.",
        );
    if (debt.archived)
        ensure(
            debtOutstanding(debt) === 0,
            "Settle or cancel before archiving.",
        );
    checkGroup(state, debt.groupId);
    debt.history = [
        ...(previous.history ?? []),
        {
            date: new Date().toISOString(),
            message: `Record updated by ${state.profile.displayName}. Previous amount: ${formatMoney(previous.amount)}; previous description: ${previous.description}.`,
        },
    ];
    return replaceDebt(state, debt);
}
export function archiveDebt(state: AppState, id: string) {
    return updateDebt(state, id, { archived: true });
}
export function cancelDebt(state: AppState, id: string) {
    return updateDebt(state, id, { status: "cancelled" });
}
export function recordPayment(
    state: AppState,
    debtId: string,
    input: NewPayment,
    mode: "self" | "submit" = "self",
): AppState {
    const debt = findDebt(state, debtId);
    ensure(
        debt.status !== "cancelled" && !debt.archived,
        "This debt is closed.",
    );
    const payment: Payment = {
        ...input,
        id: input.id ?? uid("payment"),
        amount: cents(input.amount, "Payment amount", true),
        method: text(input.method, "Payment method"),
        date: validDate(input.date ?? today()),
        status: mode === "submit" ? "submitted" : (input.status ?? "confirmed"),
        reference: input.reference?.trim() || undefined,
        recordedBy: input.recordedBy ?? state.profile.displayName,
    };
    ensure(
        payment.status === "submitted" || payment.status === "confirmed",
        "New payments must be submitted or self-recorded.",
    );
    ensure(
        !state.debts.some((d) => d.payments.some((p) => p.id === payment.id)),
        "This payment already exists.",
    );
    if (payment.reference)
        ensure(
            !debt.payments.some(
                (p) =>
                    p.reference &&
                    normalized(p.reference) === normalized(payment.reference!),
            ),
            "This reference has already been recorded.",
        );
    ensure(
        payment.amount <= debtOutstanding(debt) - submittedTotal(debt),
        "Payment exceeds the outstanding balance after pending payments.",
    );
    return notify(
        replaceDebt(state, { ...debt, payments: [...debt.payments, payment] }),
        {
            type: "payment",
            title:
                payment.status === "submitted"
                    ? "Payment awaiting review"
                    : "Payment recorded",
            message: `${formatMoney(payment.amount)} · ${debt.person}`,
            debtId,
        },
    );
}
export function confirmPayment(
    state: AppState,
    debtId: string,
    paymentId: string,
): AppState {
    const debt = findDebt(state, debtId),
        payment = debt.payments.find((p) => p.id === paymentId);
    ensure(
        payment?.status === "submitted",
        "Only a submitted payment can be confirmed once.",
    );
    ensure(
        debt.status !== "cancelled" && payment.amount <= debtOutstanding(debt),
        "This confirmation would overpay a closed debt.",
    );
    return notify(
        replaceDebt(state, {
            ...debt,
            payments: debt.payments.map((p) =>
                p.id === paymentId ? { ...p, status: "confirmed" } : p,
            ),
        }),
        {
            type: "payment",
            title: "Payment self-confirmed",
            message: `${debt.person} · ${formatMoney(payment.amount)}`,
            debtId,
        },
    );
}
export function disputePayment(
    state: AppState,
    debtId: string,
    paymentId: string,
): AppState {
    const debt = findDebt(state, debtId);
    ensure(
        debt.payments.some(
            (p) => p.id === paymentId && p.status === "submitted",
        ),
        "Only submitted payments can be disputed.",
    );
    return replaceDebt(state, {
        ...debt,
        payments: debt.payments.map((p) =>
            p.id === paymentId ? { ...p, status: "disputed" } : p,
        ),
    });
}
export function addGroup(state: AppState, input: NewGroup): AppState {
    const members = input.members.map((m) => text(m, "Member"));
    ensure(
        new Set(members.map(normalized)).size === members.length,
        "Members must be unique.",
    );
    const group: Group = {
        ...input,
        id: input.id ?? uid("group"),
        name: text(input.name, "Group name"),
        members,
        goals: input.goals ?? [],
    };
    ensure(
        !state.groups.some((g) => g.id === group.id),
        "This group already exists.",
    );
    return notify(
        { ...state, groups: [group, ...state.groups] },
        {
            type: "group",
            title: "A new group, a new shared plan",
            message: `${group.name} · ${group.members.length} recorded members`,
            groupId: group.id,
        },
    );
}
const isSelf = (_state: AppState, person: string) =>
    normalized(person) === "you";
export function addBill(state: AppState, input: NewBill): AppState {
    checkGroup(state, input.groupId);
    ensure(
        input.participants.filter((p) => isSelf(state, p)).length <= 1,
        "Include yourself only once.",
    );
    const bill: Bill = {
        ...input,
        id: input.id ?? uid("bill"),
        title: text(input.title, "Bill name"),
        date: validDate(input.date ?? today()),
        result: calculateSplit(input),
    };
    ensure(bill.result.total > 0, "Bill total must be greater than zero.");
    ensure(
        !state.bills.some((b) => b.id === bill.id),
        "This bill already exists.",
    );
    let next: AppState = { ...state, bills: [bill, ...state.bills] };
    for (const transfer of bill.result.transfers) {
        const receiving = isSelf(state, transfer.to),
            paying = isSelf(state, transfer.from);
        if (receiving || paying)
            next = addDebt(next, {
                person: receiving ? transfer.from : transfer.to,
                description: bill.title,
                amount: transfer.amount,
                direction: receiving ? "lent" : "borrowed",
                date: bill.date,
                groupId: bill.groupId,
                billId: bill.id,
                status: "private",
            });
    }
    return next;
}
export function addContributionGoal(
    state: AppState,
    groupId: string,
    input: Omit<ContributionGoal, "id" | "contributions"> & { id?: string },
): AppState {
    checkGroup(state, groupId);
    const goal: ContributionGoal = {
        ...input,
        id: input.id ?? uid("goal"),
        title: text(input.title, "Goal title"),
        target: cents(input.target, "Goal target", true),
        contributions: [],
    };
    if (goal.deadline) validDate(goal.deadline);
    ensure(
        !state.groups
            .find((g) => g.id === groupId)!
            .goals.some((g) => g.id === goal.id),
        "This goal already exists.",
    );
    return {
        ...state,
        groups: state.groups.map((g) =>
            g.id === groupId ? { ...g, goals: [...g.goals, goal] } : g,
        ),
    };
}
export function recordContribution(
    state: AppState,
    groupId: string,
    goalId: string,
    input: Omit<Contribution, "id" | "date"> & { id?: string; date?: string },
): AppState {
    const group = state.groups.find((g) => g.id === groupId),
        goal = group?.goals.find((g) => g.id === goalId);
    ensure(group && goal, "Contribution goal not found.");
    const c: Contribution = {
        ...input,
        id: input.id ?? uid("contribution"),
        person: text(input.person, "Contributor"),
        amount: cents(input.amount, "Contribution", true),
        date: validDate(input.date ?? today()),
    };
    ensure(group.members.includes(c.person), "Choose a group member.");
    ensure(
        !goal.contributions.some(
            (p) =>
                p.id === c.id ||
                Boolean(c.reference && p.reference === c.reference),
        ),
        "This contribution already exists.",
    );
    return {
        ...state,
        groups: state.groups.map((g) =>
            g.id === groupId
                ? {
                      ...g,
                      goals: g.goals.map((p) =>
                          p.id === goalId
                              ? { ...p, contributions: [...p.contributions, c] }
                              : p,
                      ),
                  }
                : g,
        ),
    };
}
export function confirmContribution(
    state: AppState,
    groupId: string,
    goalId: string,
    id: string,
): AppState {
    ensure(
        state.groups
            .find((g) => g.id === groupId)
            ?.goals.find((g) => g.id === goalId)
            ?.contributions.some((c) => c.id === id && c.status === "pledged"),
        "Only an existing pledge can be confirmed once.",
    );
    return {
        ...state,
        groups: state.groups.map((g) =>
            g.id === groupId
                ? {
                      ...g,
                      goals: g.goals.map((p) =>
                          p.id === goalId
                              ? {
                                    ...p,
                                    contributions: p.contributions.map((c) =>
                                        c.id === id
                                            ? { ...c, status: "confirmed" }
                                            : c,
                                    ),
                                }
                              : p,
                      ),
                  }
                : g,
        ),
    };
}
export function addReminder(state: AppState, input: NewReminder): AppState {
    if (input.debtId)
        ensure(
            debtOutstanding(findDebt(state, input.debtId)) > 0,
            "This debt is settled.",
        );
    const reminder: Reminder = {
        ...input,
        id: input.id ?? uid("reminder"),
        person: text(input.person, "Person"),
        title: text(input.title, "Reminder title"),
        date: validDate(input.date),
        status: "scheduled",
    };
    ensure(
        !state.reminders.some((r) => r.id === reminder.id),
        "Reminder already exists.",
    );
    return { ...state, reminders: [reminder, ...state.reminders] };
}
export function markReminderSent(state: AppState, id: string): AppState {
    const reminder = state.reminders.find((r) => r.id === id);
    ensure(
        reminder?.status === "scheduled",
        "Only scheduled reminders can be marked as sent.",
    );
    return {
        ...state,
        reminders: state.reminders.map((r) =>
            r.id === id
                ? { ...r, status: "sent", sentAt: new Date().toISOString() }
                : r,
        ),
    };
}
export function cancelReminder(state: AppState, id: string): AppState {
    ensure(
        state.reminders.some((r) => r.id === id && r.status === "scheduled"),
        "Only scheduled reminders can be cancelled.",
    );
    return {
        ...state,
        reminders: state.reminders.map((r) =>
            r.id === id ? { ...r, status: "cancelled" } : r,
        ),
    };
}
export function markNotificationRead(state: AppState, id?: string): AppState {
    return {
        ...state,
        notifications: state.notifications.map((n) =>
            !id || n.id === id ? { ...n, read: true } : n,
        ),
    };
}
export function createEmptyState(profile: Partial<Profile> = {}): AppState {
    return {
        version: 1,
        profile: {
            name: "",
            displayName: "",
            email: "",
            paymentMethods: [],
            preferences: {
                language: "en",
                reminders: true,
                weeklyDigest: false,
            },
            ...profile,
        },
        debts: [],
        groups: [],
        bills: [],
        reminders: [],
        notifications: [],
    };
}
export function createDemoState(asOf = today()): AppState {
    validDate(asOf);
    let state = createEmptyState({
        name: "Joaquin Dela Cruz",
        displayName: "Joaquin",
        avatar: "/images/joaquin.jpg",
        email: "joaquin@example.com",
        mobile: "09171234567",
        paymentMethods: [
            {
                type: "GCash",
                name: "Joaquin Dela Cruz",
                account: "09171234567",
            },
        ],
    });
    state.groups = [
        {
            id: "barkada",
            name: "Barkada Trip",
            category: "Travel",
            description:
                "A little sun, a lot of memories. Our next beach escape, all in one place.",
            members: ["You", "Ana", "Miguel", "Juan D.", "Ken L.", "Sofia"],
            image: "/images/beach.jpg",
            goals: [
                {
                    id: "beach-fund",
                    title: "Barkada beach trip fund",
                    target: 1000000,
                    deadline: shiftDate(asOf, 30),
                    contributions: [
                        {
                            id: "goal-you",
                            person: "You",
                            amount: 250000,
                            date: asOf,
                            status: "confirmed",
                        },
                        {
                            id: "goal-ana",
                            person: "Ana",
                            amount: 250000,
                            date: asOf,
                            status: "pledged",
                        },
                        {
                            id: "goal-miguel",
                            person: "Miguel",
                            amount: 500000,
                            date: asOf,
                            status: "confirmed",
                        },
                    ],
                },
            ],
        },
        {
            id: "roommates",
            name: "Roommates",
            category: "Home",
            description:
                "Our place. Our shared bills. Keeping things fair at home.",
            members: ["You", "Maria S.", "Luis", "Bea"],
            image: "/images/home.jpg",
            goals: [],
        },
        {
            id: "cs-project",
            name: "CS Project",
            category: "School",
            description: "Building our final project, together.",
            members: ["You", "Luis", "Sofia", "Ken L.", "Juan D."],
            image: "/images/project.jpg",
            goals: [],
        },
    ];
    state = addBill(state, {
        id: "bill-beach",
        title: "Beach trip contributions",
        groupId: "barkada",
        date: shiftDate(asOf, -2),
        amount: 240000,
        mode: "custom",
        participants: ["You", "Ana", "Miguel"],
        customAmounts: { You: 120000, Ana: 80000, Miguel: 40000 },
        payers: [{ person: "You", amount: 240000 }],
    });
    const ana = state.debts.find((d) => d.person === "Ana")!;
    state = recordPayment(state, ana.id, {
        amount: 10000,
        method: "GCash",
        date: shiftDate(asOf, -1),
        reference: "DEMO-BEACH-001",
    });
    state = addBill(state, {
        id: "bill-electricity",
        title: "Electricity bill",
        groupId: "roommates",
        date: shiftDate(asOf, -3),
        amount: 180000,
        mode: "equal",
        participants: ["You", "Maria S.", "Luis"],
        payers: [{ person: "Maria S.", amount: 180000 }],
    });
    state = addBill(state, {
        id: "bill-project",
        title: "Project materials",
        groupId: "cs-project",
        date: shiftDate(asOf, -5),
        amount: 100000,
        mode: "custom",
        participants: ["You", "Luis", "Sofia"],
        customAmounts: { You: 25000, Luis: 25000, Sofia: 50000 },
        payers: [{ person: "Luis", amount: 100000 }],
    });
    state = addDebt(state, {
        id: "debt-ken",
        person: "Ken L.",
        avatar: "/images/ken.jpg",
        description: "Borrowed cash",
        amount: 200000,
        direction: "lent",
        date: shiftDate(asOf, -4),
        dueDate: shiftDate(asOf, 7),
    });
    state = addDebt(state, {
        id: "debt-juan",
        person: "Juan D.",
        avatar: "/images/juan.jpg",
        description: "Dinner at Jollibee",
        amount: 35000,
        direction: "lent",
        date: shiftDate(asOf, -1),
        dueDate: shiftDate(asOf, 2),
    });
    state.reminders = [
        {
            id: "reminder-juan",
            debtId: "debt-juan",
            person: "Juan D.",
            title: "Dinner at Jollibee",
            message:
                "Hi Juan! Friendly reminder lang about our ₱350 dinner balance. Thank you!",
            date: shiftDate(asOf, 2),
            status: "scheduled",
            channel: "in-app",
        },
        {
            id: "reminder-ken",
            debtId: "debt-ken",
            person: "Ken L.",
            title: "Borrowed cash",
            message: "Uy Ken! Reminder lang sa ₱2,000 natin. Salamat!",
            date: shiftDate(asOf, 7),
            status: "scheduled",
            channel: "in-app",
        },
    ];
    state.notifications = [
        {
            id: "welcome",
            title: "Welcome to your demo workspace",
            message:
                "These are sample records. Explore freely, then create an account to start fresh.",
            date: `${asOf}T08:00:00+08:00`,
            read: false,
            type: "system",
        },
        {
            id: "beach-progress",
            title: "Your beach fund is getting there",
            message:
                "₱7,500 received. Pledges are tracked separately from confirmed contributions.",
            date: `${asOf}T07:30:00+08:00`,
            read: false,
            type: "group",
            groupId: "barkada",
        },
    ];
    return state;
}
