import {
    reminderSchedule,
    scheduleParts,
    scheduledInstant,
} from "../../shared/reminders";
import type { ReminderChange } from "../../shared/reminders";
import { useRef, useState } from "react";
import { describeError } from "@untangph/auth";
import type { FormEvent } from "react";
import {
    ActivityTable,
    Avatar,
    Empty,
    GroupCard,
    PageHeading,
    SectionTitle,
    SummaryCard,
} from "./App";
import type { Modal } from "./App";
import { Icon } from "./Icons";
import { usePageTab } from "./routing";
import { useProfilePhoto } from "./profilePhoto";
import {
    addContributionGoal,
    recordContribution,
    confirmContribution,
    getGoalSummary,
    getSummary,
    groupSummary,
    debtOutstanding,
    confirmedTotal,
    debtStatus,
    formatMoney as money,
    formatDate,
    today,
    parseMoney,
    cancelReminder,
    markReminderSent,
    shiftDate,
} from "./finance";
import type { AppState, Debt, Group, Bill, Reminder } from "./finance";
type Save = (s: AppState, m: string) => void;
const total = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

export function Tracker({
    state,
    onSelect,
    open,
}: {
    state: AppState;
    onSelect: (d: Debt) => void;
    open: (m: Modal) => void;
}) {
    const [tab, setTab] = useState("all"),
        [search, setSearch] = useState(""),
        [sort, setSort] = useState("newest"),
        [from, setFrom] = useState(""),
        [to, setTo] = useState(""),
        [due, setDue] = useState(""),
        [min, setMin] = useState(""),
        [max, setMax] = useState(""),
        [filters, setFilters] = useState(false),
        [archived, setArchived] = useState(false);
    const s = getSummary(state),
        debts = state.debts
            .filter(
                (d) =>
                    (archived || !d.archived) &&
                    `${d.person} ${d.description}`
                        .toLowerCase()
                        .includes(search.toLowerCase()) &&
                    (!from || d.date >= from) &&
                    (!to || d.date <= to) &&
                    (!due || Boolean(d.dueDate && d.dueDate <= due)) &&
                    (!min || debtOutstanding(d) >= Number(min) * 100) &&
                    (!max || debtOutstanding(d) <= Number(max) * 100) &&
                    (tab === "all" ||
                        (tab === "lent" &&
                            d.direction === "lent" &&
                            debtOutstanding(d) > 0) ||
                        (tab === "borrowed" &&
                            d.direction === "borrowed" &&
                            debtOutstanding(d) > 0) ||
                        (tab === "partial" &&
                            confirmedTotal(d) > 0 &&
                            debtOutstanding(d) > 0) ||
                        tab === debtStatus(d)),
            )
            .sort((a, b) =>
                sort === "amount"
                    ? debtOutstanding(b) - debtOutstanding(a)
                    : sort === "oldest"
                      ? a.date.localeCompare(b.date)
                      : sort === "name"
                        ? a.person.localeCompare(b.person)
                        : b.date.localeCompare(a.date),
            );
    return (
        <>
            <PageHeading
                eyebrow="KEEP IT CLEAR. KEEP IT FRIENDLY."
                title="Utang tracker"
                description="Every little lend, borrow, and repayment. In one place."
                action={
                    <div className="heading-buttons">
                        <button
                            className="button secondary"
                            onClick={() => open({ type: "split" })}
                        >
                            <Icon name="split" size={17} />
                            Split a bill
                        </button>
                        <button
                            className="button primary"
                            onClick={() => open({ type: "debt" })}
                        >
                            <Icon name="plus" size={17} />
                            Add utang
                        </button>
                    </div>
                }
            />
            <div className="overview-grid">
                <SummaryCard
                    type="positive"
                    icon="down"
                    label="Friends owe you"
                    amount={s.receivable}
                    foot={`${s.peopleOwe} people with outstanding balances`}
                />
                <SummaryCard
                    type="negative"
                    icon="up"
                    label="You owe"
                    amount={s.payable}
                    foot={`${s.peopleOwed} people to pay back`}
                />
                <SummaryCard
                    type="teal"
                    icon="wallet"
                    label="Net outstanding"
                    amount={s.net}
                    foot="Receivables minus payables"
                />
            </div>
            <div className="panel tracker-panel">
                <div className="tabs">
                    {[
                        { id: "all", label: "All transactions" },
                        { id: "lent", label: "Friends owe me" },
                        { id: "borrowed", label: "I owe" },
                        { id: "partial", label: "Partially paid" },
                        { id: "paid", label: "Settled" },
                        { id: "overdue", label: "Overdue" },
                    ].map((t) => (
                        <button
                            className={tab === t.id ? "active" : ""}
                            key={t.id}
                            onClick={() => setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div className="table-toolbar">
                    <label className="search-field">
                        <Icon name="search" size={17} />
                        <input
                            aria-label="Search transactions"
                            placeholder="Search people or expenses…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </label>
                    <button
                        className={`button secondary ${filters ? "selected" : ""}`}
                        onClick={() => setFilters(!filters)}
                    >
                        <Icon name="filter" size={17} />
                        Filters
                    </button>
                    <select
                        className="field sort-field"
                        aria-label="Sort transactions"
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                    >
                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                        <option value="amount">Highest balance</option>
                        <option value="name">Name A–Z</option>
                    </select>
                </div>
                {filters && (
                    <div className="filter-fields">
                        <label>
                            From
                            <input
                                className="field"
                                type="date"
                                value={from}
                                onChange={(e) => setFrom(e.target.value)}
                            />
                        </label>
                        <label>
                            Until
                            <input
                                className="field"
                                type="date"
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                            />
                        </label>
                        <label>
                            Due by
                            <input
                                className="field"
                                type="date"
                                value={due}
                                onChange={(e) => setDue(e.target.value)}
                            />
                        </label>
                        <label>
                            Min. ₱
                            <input
                                className="field"
                                type="number"
                                min="0"
                                value={min}
                                onChange={(e) => setMin(e.target.value)}
                            />
                        </label>
                        <label>
                            Max. ₱
                            <input
                                className="field"
                                type="number"
                                min="0"
                                value={max}
                                onChange={(e) => setMax(e.target.value)}
                            />
                        </label>
                        <label className="checkbox-label">
                            <input
                                type="checkbox"
                                checked={archived}
                                onChange={(e) => setArchived(e.target.checked)}
                            />
                            Include archives
                        </label>
                        <button
                            className="text-button"
                            onClick={() => {
                                setFrom("");
                                setTo("");
                                setDue("");
                                setMin("");
                                setMax("");
                                setArchived(false);
                            }}
                        >
                            Clear filters
                        </button>
                    </div>
                )}
                <ActivityTable
                    debts={debts}
                    state={state}
                    onSelect={onSelect}
                />
                <div className="table-footer">
                    <span>{debts.length} records</span>
                    <span>
                        <Icon name="lock" size={13} />
                        Private records · Only visible to you
                    </span>
                </div>
            </div>
        </>
    );
}

export function GroupsPage({
    state,
    profileAvatar,
    group,
    onSelect,
    open,
    onNavigate,
    onSave,
}: {
    state: AppState;
    profileAvatar?: string | null;
    group?: Group;
    onSelect: (d: Debt) => void;
    open: (m: Modal) => void;
    onNavigate: (id?: string) => void;
    onSave: Save;
}) {
    const [tab, setTab] = usePageTab(
            ["expenses", "members", "contributions", "settlements"],
            "expenses",
        ),
        [error, setError] = useState(""),
        [form, setForm] = useState<{
            type: "goal" | "contribution";
            goalId?: string;
        } | null>(null);
    const summary = getSummary(state);
    function action(fn: () => AppState, message: string) {
        try {
            onSave(fn(), message);
            setForm(null);
            setError("");
        } catch (f) {
            setError((f as Error).message);
        }
    }
    if (!group)
        return (
            <>
                <PageHeading
                    eyebrow="BETTER, TOGETHER"
                    title="Group expenses"
                    description="Shared plans. Fair shares. One place for it all."
                    action={
                        <button
                            className="button primary"
                            onClick={() => open({ type: "group" })}
                        >
                            <Icon name="plus" size={17} />
                            Create group
                        </button>
                    }
                />
                <div className="group-page-summary">
                    <span>
                        <Icon name="groups" />
                        <b>{state.groups.length}</b> active groups
                    </span>
                    <span>
                        <Icon name="receipt" />
                        <b>{money(summary.groupExpenses)}</b> shared expenses
                    </span>
                    <button
                        className="button secondary"
                        onClick={() => open({ type: "split" })}
                    >
                        <Icon name="split" size={17} />
                        Split a bill
                    </button>
                </div>
                <div className="group-grid full">
                    {state.groups.map((g) => (
                        <GroupCard
                            key={g.id}
                            state={state}
                            group={g}
                            onClick={() => onNavigate(g.id)}
                            large
                        />
                    ))}
                    {!state.groups.length && (
                        <Empty
                            icon="groups"
                            title="Your next shared adventure starts here"
                            description="Create a group for trips, roommates, or anything in between."
                        />
                    )}
                </div>
                <div className="info-note">
                    <Icon name="info" size={17} />
                    Groups are private records you manage. Online invitations
                    and shared member access are coming in a future update.
                </div>
            </>
        );
    const g = groupSummary(state, group.id),
        debts = state.debts.filter(
            (d) => d.groupId === group.id && !d.archived,
        );
    return (
        <>
            <button
                className="text-button back-link"
                onClick={() => onNavigate()}
            >
                <Icon name="arrowLeft" size={16} />
                All groups
            </button>
            <PageHeading
                eyebrow={group.category.toUpperCase()}
                title={group.name}
                description={
                    group.description || "Shared moments, all accounted for."
                }
                action={
                    <button
                        className="button primary"
                        onClick={() =>
                            open({ type: "split", groupId: group.id })
                        }
                    >
                        <Icon name="plus" size={17} />
                        Add expense
                    </button>
                }
            />
            <div className="overview-grid">
                <SummaryCard
                    icon="receipt"
                    type="teal"
                    label="Shared expenses"
                    amount={g.expenseTotal}
                    foot={`${group.members.length} members`}
                />
                <SummaryCard
                    icon="down"
                    type="positive"
                    label="You should receive"
                    amount={g.receivable}
                    foot="Outstanding group balances"
                />
                <SummaryCard
                    icon="up"
                    type="negative"
                    label="You need to pay"
                    amount={g.payable}
                    foot="Outstanding group balances"
                />
            </div>
            <div className="tabs page-tabs">
                {["expenses", "members", "contributions", "settlements"].map(
                    (t) => (
                        <button
                            className={tab === t ? "active" : ""}
                            key={t}
                            onClick={() => {
                                setTab(t);
                                setForm(null);
                                setError("");
                            }}
                        >
                            {t[0].toUpperCase() + t.slice(1)}
                        </button>
                    ),
                )}
            </div>
            {error && (
                <div className="notice error" role="alert">
                    {error}
                </div>
            )}
            {tab === "expenses" && (
                <div className="panel">
                    <SectionTitle
                        title="Expense history"
                        subtitle="Original bills and your related utang records."
                    />
                    {state.bills
                        .filter((b) => b.groupId === group.id)
                        .map((b) => (
                            <button
                                className="bill-row"
                                key={b.id}
                                onClick={() =>
                                    open({ type: "bill", billId: b.id })
                                }
                            >
                                <span className="action-icon">
                                    <Icon name="receipt" />
                                </span>
                                <span>
                                    <b>{b.title}</b>
                                    <small>
                                        {formatDate(b.date)} ·{" "}
                                        {b.participants.length} participants ·{" "}
                                        {b.mode} split
                                    </small>
                                </span>
                                <strong>{money(b.result.total)}</strong>
                                <Icon name="chevron" size={16} />
                            </button>
                        ))}
                    {!state.bills.some((b) => b.groupId === group.id) && (
                        <Empty
                            title="No shared expenses yet"
                            description="Add an expense and select who took part."
                        />
                    )}
                    <h3 className="subheading">Your outstanding records</h3>
                    <ActivityTable
                        debts={debts}
                        state={state}
                        onSelect={onSelect}
                    />
                </div>
            )}
            {tab === "members" && (
                <div className="panel">
                    <SectionTitle
                        title={`${group.members.length} group members`}
                        subtitle="Participants in your private bookkeeping group."
                    />
                    {group.members.map((m, i) => (
                        <div className="member-row" key={m}>
                            <Avatar
                                name={m}
                                profile={{
                                    ...state.profile,
                                    avatar:
                                        profileAvatar ?? state.profile.avatar,
                                }}
                            />
                            <span>
                                <b>{m}</b>
                                <small>
                                    {i === 0
                                        ? "Organizer · You"
                                        : "Recorded participant"}
                                </small>
                            </span>
                            {i > 0 && (
                                <button
                                    className="text-button danger"
                                    onClick={() => {
                                        if (
                                            debts.some(
                                                (d) =>
                                                    d.person === m &&
                                                    debtOutstanding(d) > 0,
                                            )
                                        ) {
                                            setError(
                                                "Settle this member’s outstanding balance before removing them.",
                                            );
                                            return;
                                        }
                                        if (
                                            window.confirm(
                                                `Remove ${m} from this private group?`,
                                            )
                                        )
                                            onSave(
                                                {
                                                    ...state,
                                                    groups: state.groups.map(
                                                        (g) =>
                                                            g.id === group.id
                                                                ? {
                                                                      ...g,
                                                                      members:
                                                                          g.members.filter(
                                                                              (
                                                                                  n,
                                                                              ) =>
                                                                                  n !==
                                                                                  m,
                                                                          ),
                                                                  }
                                                                : g,
                                                    ),
                                                },
                                                "Member removed",
                                            );
                                    }}
                                >
                                    Remove
                                </button>
                            )}
                        </div>
                    ))}
                    <form
                        className="inline-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const f = e.currentTarget,
                                name = String(
                                    new FormData(f).get("member"),
                                ).trim();
                            if (
                                !name ||
                                group.members.some(
                                    (m) =>
                                        m.toLowerCase() === name.toLowerCase(),
                                )
                            ) {
                                setError("Enter a unique member name.");
                                return;
                            }
                            onSave(
                                {
                                    ...state,
                                    groups: state.groups.map((g) =>
                                        g.id === group.id
                                            ? {
                                                  ...g,
                                                  members: [...g.members, name],
                                              }
                                            : g,
                                    ),
                                },
                                "Member added",
                            );
                            f.reset();
                        }}
                    >
                        <input
                            className="field"
                            name="member"
                            aria-label="New member name"
                            placeholder="Member’s name"
                            maxLength={80}
                            required
                        />
                        <button className="button primary">Add member</button>
                    </form>
                    <p className="info-note">
                        <Icon name="lock" size={17} />
                        Adding a name does not send an invitation or grant
                        account access.
                    </p>
                </div>
            )}
            {tab === "contributions" && (
                <div className="panel">
                    <SectionTitle
                        title="A shared goal, one contribution at a time"
                        action={
                            <button
                                className="button secondary"
                                onClick={() => setForm({ type: "goal" })}
                            >
                                <Icon name="plus" size={16} />
                                New goal
                            </button>
                        }
                    />
                    {form && (
                        <form
                            className="goal-form"
                            onSubmit={(e) => {
                                e.preventDefault();
                                const d = new FormData(e.currentTarget);
                                action(
                                    () =>
                                        form.type === "goal"
                                            ? addContributionGoal(
                                                  state,
                                                  group.id,
                                                  {
                                                      title: String(
                                                          d.get("title"),
                                                      ),
                                                      target: parseMoney(
                                                          String(
                                                              d.get("amount"),
                                                          ),
                                                      ),
                                                      deadline:
                                                          String(
                                                              d.get("date"),
                                                          ) || undefined,
                                                  },
                                              )
                                            : recordContribution(
                                                  state,
                                                  group.id,
                                                  form.goalId!,
                                                  {
                                                      person: String(
                                                          d.get("person"),
                                                      ),
                                                      amount: parseMoney(
                                                          String(
                                                              d.get("amount"),
                                                          ),
                                                      ),
                                                      date: String(
                                                          d.get("date"),
                                                      ),
                                                      status: String(
                                                          d.get("status"),
                                                      ) as
                                                          | "pledged"
                                                          | "confirmed",
                                                  },
                                              ),
                                    "Contribution records updated",
                                );
                            }}
                        >
                            <h3>
                                {form.type === "goal"
                                    ? "Create a contribution goal"
                                    : "Record a contribution"}
                            </h3>
                            <div className="form-grid">
                                {form.type === "goal" ? (
                                    <label className="field-label">
                                        Goal name
                                        <input
                                            className="field"
                                            name="title"
                                            required
                                            maxLength={120}
                                        />
                                    </label>
                                ) : (
                                    <label className="field-label">
                                        Member
                                        <select className="field" name="person">
                                            {group.members.map((m) => (
                                                <option key={m}>{m}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                                <label className="field-label">
                                    {form.type === "goal"
                                        ? "Target"
                                        : "Contribution"}{" "}
                                    amount (₱)
                                    <input
                                        className="field"
                                        name="amount"
                                        type="number"
                                        min="0.01"
                                        step="0.01"
                                        required
                                    />
                                </label>
                                <label className="field-label">
                                    {form.type === "goal"
                                        ? "Target date (optional)"
                                        : "Date"}
                                    <input
                                        className="field"
                                        name="date"
                                        type="date"
                                        defaultValue={
                                            form.type === "contribution"
                                                ? today()
                                                : ""
                                        }
                                        required={form.type === "contribution"}
                                    />
                                </label>
                                {form.type === "contribution" && (
                                    <label className="field-label">
                                        Record as
                                        <select className="field" name="status">
                                            <option value="confirmed">
                                                Received · self-recorded
                                            </option>
                                            <option value="pledged">
                                                Pledged · not yet received
                                            </option>
                                        </select>
                                    </label>
                                )}
                            </div>
                            <div className="form-actions">
                                <button
                                    className="button secondary"
                                    type="button"
                                    onClick={() => setForm(null)}
                                >
                                    Cancel
                                </button>
                                <button className="button primary">
                                    Save{" "}
                                    {form.type === "goal"
                                        ? "goal"
                                        : "contribution"}
                                </button>
                            </div>
                        </form>
                    )}
                    {group.goals.map((goal) => {
                        const s = getGoalSummary(goal);
                        return (
                            <div className="goal-card" key={goal.id}>
                                <div className="goal-header">
                                    <span className="action-icon">
                                        <Icon name="target" />
                                    </span>
                                    <div>
                                        <h3>{goal.title}</h3>
                                        <small>
                                            {goal.deadline
                                                ? `Target: ${formatDate(goal.deadline)}`
                                                : "Your shared contribution fund"}
                                        </small>
                                    </div>
                                    <button
                                        className="button primary"
                                        onClick={() =>
                                            setForm({
                                                type: "contribution",
                                                goalId: goal.id,
                                            })
                                        }
                                    >
                                        Record contribution
                                    </button>
                                </div>
                                <div className="goal-amount">
                                    <strong>{money(s.confirmed)}</strong>
                                    <span>
                                        received of {money(goal.target)}
                                    </span>
                                    <b>{Math.round(s.progress)}%</b>
                                </div>
                                <div className="progress">
                                    <span style={{ width: `${s.progress}%` }} />
                                </div>
                                <p className="muted">
                                    {money(s.remaining)} to go ·{" "}
                                    {money(s.pledged)} pledged separately
                                </p>
                                {goal.contributions.map((c) => (
                                    <div
                                        className="contribution-row"
                                        key={c.id}
                                    >
                                        <Avatar
                                            name={c.person}
                                            profile={{
                                                ...state.profile,
                                                avatar:
                                                    profileAvatar ??
                                                    state.profile.avatar,
                                            }}
                                            small
                                        />
                                        <b>{c.person}</b>
                                        <strong>{money(c.amount)}</strong>
                                        <span
                                            className={`badge ${c.status === "confirmed" ? "paid" : "pending"}`}
                                        >
                                            {c.status === "confirmed"
                                                ? "Received · self-recorded"
                                                : "Pledged"}
                                        </span>
                                        {c.status === "pledged" && (
                                            <button
                                                className="text-button"
                                                onClick={() =>
                                                    action(
                                                        () =>
                                                            confirmContribution(
                                                                state,
                                                                group.id,
                                                                goal.id,
                                                                c.id,
                                                            ),
                                                        "Contribution self-confirmed",
                                                    )
                                                }
                                            >
                                                Confirm receipt
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        );
                    })}
                    {!group.goals.length && !form && (
                        <Empty
                            icon="target"
                            title="Something to work toward, together"
                            description="Create a contribution goal and track pledges separately from money received."
                        />
                    )}
                </div>
            )}
            {tab === "settlements" && (
                <div className="panel">
                    <SectionTitle
                        title="Your group settlement plan"
                        subtitle="Bill transfers are simplified when you save a split. Outstanding records reflect repayments."
                    />
                    {debts
                        .filter((d) => debtOutstanding(d) > 0)
                        .map((d) => (
                            <div className="settlement-row" key={d.id}>
                                <Avatar name={d.person} src={d.avatar} />
                                <span>
                                    <b>
                                        {d.direction === "lent"
                                            ? `${d.person} → You`
                                            : `You → ${d.person}`}
                                    </b>
                                    <small>{d.description}</small>
                                </span>
                                <strong
                                    className={
                                        d.direction === "lent"
                                            ? "text-positive"
                                            : "text-negative"
                                    }
                                >
                                    {money(debtOutstanding(d))}
                                </strong>
                                <button
                                    className="button secondary"
                                    onClick={() =>
                                        open({ type: "payment", debtId: d.id })
                                    }
                                >
                                    Record payment
                                </button>
                            </div>
                        ))}
                    {!debts.some((d) => debtOutstanding(d) > 0) && (
                        <Empty
                            icon="check"
                            title="All settled up"
                            description="Everyone’s square. That’s a good feeling."
                        />
                    )}
                </div>
            )}
        </>
    );
}

export function RemindersPage({
    state,
    open,
    onSave,
    sendAccount,
    changeAccount,
}: {
    state: AppState;
    open: (m: Modal) => void;
    onSave: (
        state: AppState,
        message: string,
    ) => void | boolean | Promise<boolean>;
    sendAccount?: (reminder: Reminder) => Promise<Reminder>;
    changeAccount?: (
        reminder: Reminder,
        change: ReminderChange,
    ) => Promise<Reminder>;
}) {
    const [tab, setTab] = useState("scheduled"),
        [error, setError] = useState(""),
        [notice, setNotice] = useState(""),
        [editing, setEditing] = useState<string | null>(null),
        [sending, setSending] = useState<string | null>(null);
    const receipts = useRef(new Map<string, Reminder>());
    const inFlight = useRef(false);
    async function send(reminder: Reminder) {
        if (!sendAccount || !reminder.account || inFlight.current) return;
        inFlight.current = true;
        setSending(reminder.id);
        setError("");
        setNotice("");
        try {
            const key = reminder.account.requestId;
            const sent =
                receipts.current.get(key) ?? (await sendAccount(reminder));
            receipts.current.set(key, sent);
            const saved = sent.serverId
                ? true
                : await onSave(
                      {
                          ...state,
                          reminders: state.reminders.map((item) =>
                              item.id === reminder.id ? sent : item,
                          ),
                      },
                      "Reminder sent to " + reminder.person,
                  );
            if (saved === false)
                throw new Error(
                    "The account received your reminder, but its history could not be saved. Retry this action to save the receipt safely.",
                );
            setNotice(
                "Reminder sent to " +
                    reminder.person +
                    " in their in-app notifications.",
            );
        } catch (failure) {
            setError(
                failure instanceof Error && !("status" in failure)
                    ? failure.message
                    : describeError(failure),
            );
        } finally {
            setSending(null);
            inFlight.current = false;
        }
    }
    async function change(reminder: Reminder, update: ReminderChange) {
        if (!changeAccount || inFlight.current) return;
        inFlight.current = true;
        setSending(reminder.id);
        setError("");
        try {
            await changeAccount(reminder, update);
            setEditing(null);
            setNotice(
                update.action === "cancel"
                    ? "Reminder cancelled"
                    : "Reminder updated",
            );
        } catch (e) {
            setError(describeError(e));
        } finally {
            inFlight.current = false;
            setSending(null);
        }
    }
    return (
        <>
            <PageHeading
                eyebrow="A FRIENDLY NUDGE"
                title="Reminders"
                description="A little follow-up. A lot less awkward."
                action={
                    <button
                        className="button primary"
                        onClick={() => open({ type: "reminder" })}
                        disabled={sending !== null}
                    >
                        <Icon name="plus" size={17} />
                        Schedule reminder
                    </button>
                }
            />
            <div className="reminder-intro">
                <span className="action-icon">
                    <Icon name="heart" size={25} />
                </span>
                <div>
                    <h3>Keep the friendship. Skip the awkwardness.</h3>
                    <p>
                        Write a kind reminder, then share it your way. Walang
                        pressure.
                    </p>
                </div>
                <span className="chip">Gentle by design</span>
            </div>
            {error && (
                <p role="alert" className="notice error">
                    {error}
                </p>
            )}
            {notice && (
                <p role="status" className="notice">
                    {notice}
                </p>
            )}
            <div className="panel">
                <div className="tabs">
                    {["scheduled", "sent", "cancelled"].map((t) => (
                        <button
                            className={tab === t ? "active" : ""}
                            onClick={() => setTab(t)}
                            key={t}
                        >
                            {t[0].toUpperCase() + t.slice(1)}{" "}
                            <span>
                                {
                                    state.reminders.filter(
                                        (r) => r.status === t,
                                    ).length
                                }
                            </span>
                        </button>
                    ))}
                </div>
                {state.reminders
                    .filter((r) => r.status === tab)
                    .map((r) => (
                        <div className="reminder-card" key={r.id}>
                            <div className="reminder-card-head">
                                <Avatar
                                    name={r.person}
                                    src={
                                        state.debts.find((debt) =>
                                            r.account
                                                ? debt.shared?.id ===
                                                  r.account.sharedDebtId
                                                : debt.id === r.debtId,
                                        )?.avatar
                                    }
                                />
                                <div>
                                    <h3>{r.person}</h3>
                                    <small>{r.title}</small>
                                    <small>
                                        {r.account
                                            ? "Registered account"
                                            : "Private follow-up"}
                                    </small>
                                </div>
                                <span
                                    className={`badge ${tab === "scheduled" ? "pending" : tab === "sent" ? "paid" : "cancelled"}`}
                                >
                                    <Icon
                                        name={
                                            tab === "scheduled"
                                                ? "clock"
                                                : "check"
                                        }
                                        size={12}
                                    />
                                    {tab === "sent"
                                        ? r.account
                                            ? "Sent to account"
                                            : "Marked as sent"
                                        : tab}
                                </span>
                            </div>
                            <blockquote>{r.message}</blockquote>
                            {r.serverId && r.status === "scheduled" && (
                                <p className="caption">
                                    Automatic delivery
                                    {r.availableAt &&
                                    r.scheduledAt &&
                                    r.availableAt > r.scheduledAt
                                        ? " · Waiting for the one-hour reminder limit"
                                        : ""}
                                </p>
                            )}
                            {r.cancelReason === "debt_unavailable" && (
                                <p className="caption">
                                    Cancelled because the debt is settled,
                                    inactive, or an account is no longer
                                    verified.
                                </p>
                            )}
                            {r.account &&
                                !r.serverId &&
                                r.status === "scheduled" && (
                                    <p className="caption">
                                        Saved manual draft. Send it when ready.
                                    </p>
                                )}
                            {editing === r.id && tab === "scheduled" && (
                                <form
                                    className="goal-form"
                                    onSubmit={async (event) => {
                                        event.preventDefault();
                                        const data = new FormData(
                                                event.currentTarget,
                                            ),
                                            message = String(
                                                data.get("message"),
                                            ).trim(),
                                            date = String(data.get("date"));
                                        if (r.serverId) {
                                            try {
                                                const local = String(
                                                        data.get(
                                                            "scheduled_local",
                                                        ),
                                                    ).split("T"),
                                                    zone = String(
                                                        data.get("timezone"),
                                                    );
                                                await change(r, {
                                                    action: "update",
                                                    message,
                                                    timezone: zone,
                                                    scheduled_at:
                                                        scheduledInstant(
                                                            local[0],
                                                            local[1],
                                                            zone,
                                                        ),
                                                });
                                            } catch (e) {
                                                setError((e as Error).message);
                                            }
                                            return;
                                        }
                                        if (!message || date < today()) {
                                            setError(
                                                "Add a message and choose today or a future date.",
                                            );
                                            return;
                                        }
                                        const saved = await onSave(
                                            {
                                                ...state,
                                                reminders: state.reminders.map(
                                                    (item) =>
                                                        item.id === r.id
                                                            ? {
                                                                  ...item,
                                                                  message,
                                                                  date,
                                                                  account:
                                                                      item.account
                                                                          ? {
                                                                                ...item.account,
                                                                                requestId:
                                                                                    crypto.randomUUID(),
                                                                            }
                                                                          : undefined,
                                                              }
                                                            : item,
                                                ),
                                            },
                                            "Reminder updated",
                                        );
                                        if (saved !== false) setEditing(null);
                                    }}
                                >
                                    <label className="field-label">
                                        Reminder message
                                        <textarea
                                            className="field"
                                            name="message"
                                            defaultValue={r.message}
                                            rows={4}
                                            required
                                            maxLength={2000}
                                        />
                                    </label>
                                    {r.serverId ? (
                                        <>
                                            <label className="field-label">
                                                Delivery date and time
                                                <input
                                                    className="field"
                                                    name="scheduled_local"
                                                    type="datetime-local"
                                                    defaultValue={(() => {
                                                        const p = scheduleParts(
                                                            r.scheduledAt!,
                                                            r.timezone!,
                                                        );
                                                        return (
                                                            p.date +
                                                            "T" +
                                                            p.time
                                                        );
                                                    })()}
                                                    required
                                                />
                                            </label>
                                            <label className="field-label">
                                                Time zone
                                                <input
                                                    className="field"
                                                    name="timezone"
                                                    defaultValue={r.timezone}
                                                    required
                                                />
                                            </label>
                                        </>
                                    ) : (
                                        <label className="field-label">
                                            Remind me on
                                            <input
                                                className="field"
                                                name="date"
                                                type="date"
                                                min={today()}
                                                defaultValue={r.date}
                                                required
                                            />
                                        </label>
                                    )}
                                    <div className="form-actions">
                                        <button
                                            type="button"
                                            className="button secondary"
                                            onClick={() => setEditing(null)}
                                        >
                                            Close editor
                                        </button>
                                        <button
                                            className="button primary"
                                            disabled={
                                                sending !== null ||
                                                Boolean(
                                                    r.account &&
                                                    receipts.current.has(
                                                        r.account.requestId,
                                                    ),
                                                )
                                            }
                                        >
                                            Save reminder changes
                                        </button>
                                    </div>
                                </form>
                            )}
                            <div className="reminder-card-footer">
                                <span>
                                    <Icon name="calendar" size={15} />
                                    {r.serverId
                                        ? reminderSchedule(r)
                                        : formatDate(r.date)}
                                </span>
                                {tab === "scheduled" && (
                                    <>
                                        <button
                                            className="text-button"
                                            disabled={
                                                sending !== null ||
                                                Boolean(
                                                    r.account &&
                                                    receipts.current.has(
                                                        r.account.requestId,
                                                    ),
                                                )
                                            }
                                            onClick={() =>
                                                setEditing(
                                                    editing === r.id
                                                        ? null
                                                        : r.id,
                                                )
                                            }
                                        >
                                            Edit reminder
                                        </button>
                                        <button
                                            className="text-button danger"
                                            disabled={
                                                sending !== null ||
                                                Boolean(
                                                    r.account &&
                                                    receipts.current.has(
                                                        r.account.requestId,
                                                    ),
                                                )
                                            }
                                            onClick={() =>
                                                r.serverId
                                                    ? void change(r, {
                                                          action: "cancel",
                                                      })
                                                    : onSave(
                                                          cancelReminder(
                                                              state,
                                                              r.id,
                                                          ),
                                                          "Reminder cancelled",
                                                      )
                                            }
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            className="button secondary"
                                            onClick={async () => {
                                                try {
                                                    await navigator.clipboard.writeText(
                                                        r.message || r.title,
                                                    );
                                                    setNotice(
                                                        "Message copied. Share it in your preferred messaging app.",
                                                    );
                                                } catch {
                                                    setError(
                                                        "Clipboard access is unavailable. Select the message and copy it manually.",
                                                    );
                                                }
                                            }}
                                        >
                                            <Icon name="copy" size={15} />
                                            Copy message
                                        </button>
                                        {r.account ? (
                                            <button
                                                className="button primary"
                                                disabled={
                                                    !sendAccount ||
                                                    sending !== null
                                                }
                                                onClick={() => void send(r)}
                                            >
                                                {sending === r.id
                                                    ? "Sending…"
                                                    : receipts.current.has(
                                                            r.account.requestId,
                                                        )
                                                      ? "Save sent reminder"
                                                      : "Send to account"}
                                            </button>
                                        ) : (
                                            <button
                                                className="button primary"
                                                disabled={sending !== null}
                                                onClick={() =>
                                                    onSave(
                                                        markReminderSent(
                                                            state,
                                                            r.id,
                                                        ),
                                                        "Marked as sent by you",
                                                    )
                                                }
                                            >
                                                I’ve sent this
                                                <Icon name="check" size={15} />
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                {!state.reminders.some((r) => r.status === tab) && (
                    <Empty
                        icon="bell"
                        title={
                            tab === "scheduled"
                                ? "A little peace and quiet"
                                : "Nothing here yet"
                        }
                        description={
                            tab === "scheduled"
                                ? "You have no upcoming reminders. Schedule a friendly follow-up when you need one."
                                : "Your reminder history will appear here."
                        }
                    />
                )}
            </div>
            <div className="info-note">
                <Icon name="info" size={17} />
                <span>
                    Account reminders send now or automatically at the scheduled
                    date and time. Recipients receive in-app notifications and
                    enabled mobile push alerts. Private follow-ups can be copied
                    and shared yourself.
                </span>
            </div>
        </>
    );
}

function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob),
        a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportRecords(debts: Debt[]) {
    const headers = [
        "Date",
        "Person",
        "Description",
        "Direction",
        "Original PHP",
        "Outstanding PHP",
        "Status",
        "Due date",
        "Payment history (date | method | amount PHP | status | reference)",
    ];
    const rows = debts.map((d) => [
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
    ]);
    const quote = (s: string) =>
        '"' + (/^[=+\-@\t\r]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"';
    download(
        new Blob(
            [
                "\uFEFF" +
                    [headers, ...rows]
                        .map((r) => r.map(quote).join(","))
                        .join("\r\n"),
            ],
            { type: "text/csv;charset=utf-8;" },
        ),
        `utangph-records-${today()}.csv`,
    );
}
export function Reports({
    state,
    onSelect,
}: {
    state: AppState;
    onSelect: (d: Debt) => void;
}) {
    const [period, setPeriod] = useState("month"),
        [group, setGroup] = useState("all"),
        [from, setFrom] = useState(""),
        [to, setTo] = useState("");
    const now = today(),
        year = Number(now.slice(0, 4)),
        month = Number(now.slice(5, 7));
    const start =
            period === "month"
                ? `${now.slice(0, 7)}-01`
                : period === "year"
                  ? `${year}-01-01`
                  : period === "last-month"
                    ? new Date(Date.UTC(year, month - 2, 1))
                          .toISOString()
                          .slice(0, 10)
                    : period === "quarter"
                      ? new Date(Date.UTC(year, month - 3, 1))
                            .toISOString()
                            .slice(0, 10)
                      : period === "custom"
                        ? from
                        : "",
        end =
            period === "last-month"
                ? new Date(Date.UTC(year, month - 1, 0))
                      .toISOString()
                      .slice(0, 10)
                : period === "custom"
                  ? to
                  : now;
    const inPeriod = (date: string) =>
            (!start || date >= start) && (!end || date <= end),
        ledger = state.debts.filter(
            (d) => group === "all" || d.groupId === group,
        ),
        selected = ledger.filter((d) => inPeriod(d.date)),
        s = getSummary({ ...state, debts: ledger });
    const repayments = (direction: string) =>
        total(
            ledger
                .filter((d) => d.direction === direction)
                .flatMap((d) =>
                    d.payments
                        .filter(
                            (p) => p.status === "confirmed" && inPeriod(p.date),
                        )
                        .map((p) => p.amount),
                ),
        );
    const monthly = Array.from({ length: 6 }, (_, i) => {
            const date = new Date(Date.UTC(year, month - 6 + i, 1)),
                key = date.toISOString().slice(0, 7);
            return {
                label: date.toLocaleDateString("en-PH", {
                    month: "short",
                    timeZone: "UTC",
                }),
                lent: total(
                    selected
                        .filter(
                            (d) =>
                                d.date.startsWith(key) &&
                                d.direction === "lent",
                        )
                        .map((d) => d.amount),
                ),
                borrowed: total(
                    selected
                        .filter(
                            (d) =>
                                d.date.startsWith(key) &&
                                d.direction === "borrowed",
                        )
                        .map((d) => d.amount),
                ),
            };
        }),
        peak = Math.max(1, ...monthly.flatMap((m) => [m.lent, m.borrowed]));
    return (
        <>
            <PageHeading
                eyebrow="SEE THE BIGGER PICTURE"
                title="Reports & insights"
                description="A little understanding goes a long way."
                action={
                    <button
                        className="button primary"
                        onClick={() => exportRecords(selected)}
                    >
                        <Icon name="download" size={17} />
                        Export records
                    </button>
                }
            />
            <div className="report-filters">
                <label>
                    Reporting period
                    <select
                        className="field"
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                    >
                        <option value="month">This month</option>
                        <option value="last-month">Last month</option>
                        <option value="quarter">Last 3 months</option>
                        <option value="year">This year</option>
                        <option value="custom">Custom range</option>
                        <option value="all">All time</option>
                    </select>
                </label>
                <label>
                    Group
                    <select
                        className="field"
                        value={group}
                        onChange={(e) => setGroup(e.target.value)}
                    >
                        <option value="all">All records</option>
                        {state.groups.map((g) => (
                            <option key={g.id} value={g.id}>
                                {g.name}
                            </option>
                        ))}
                    </select>
                </label>
                {period === "custom" && (
                    <>
                        <label>
                            From
                            <input
                                className="field"
                                type="date"
                                value={from}
                                max={to || undefined}
                                onChange={(e) => setFrom(e.target.value)}
                            />
                        </label>
                        <label>
                            Until
                            <input
                                className="field"
                                type="date"
                                value={to}
                                min={from || undefined}
                                onChange={(e) => setTo(e.target.value)}
                            />
                        </label>
                    </>
                )}
            </div>
            <div className="overview-grid">
                <SummaryCard
                    icon="down"
                    type="positive"
                    label="Current receivables"
                    amount={s.receivable}
                    foot="Current outstanding in selected group"
                />
                <SummaryCard
                    icon="up"
                    type="negative"
                    label="Current payables"
                    amount={s.payable}
                    foot="Current outstanding in selected group"
                />
                <SummaryCard
                    icon="wallet"
                    type="teal"
                    label="Net outstanding"
                    amount={s.net}
                    foot="Current receivables minus payables"
                />
            </div>
            <div className="reports-grid">
                <div className="panel">
                    <SectionTitle
                        title="Lending & borrowing"
                        subtitle="Original amounts recorded during your selected period."
                    />
                    <div className="chart-legend">
                        <span>
                            <i />
                            Lent
                        </span>
                        <span>
                            <i />
                            Borrowed
                        </span>
                    </div>
                    <div
                        className="bar-chart"
                        role="img"
                        aria-label={monthly
                            .map(
                                (m) =>
                                    `${m.label}: ${money(m.lent)} lent and ${money(m.borrowed)} borrowed`,
                            )
                            .join(". ")}
                    >
                        <div className="chart-grid-lines">
                            <span />
                            <span />
                            <span />
                            <span />
                        </div>
                        {monthly.map((m, i) => (
                            <div className="chart-month" key={i}>
                                <div className="bar-pair">
                                    <div
                                        style={{
                                            height: `${(m.lent / peak) * 100}%`,
                                        }}
                                        title={`Lent: ${money(m.lent)}`}
                                    />
                                    <div
                                        style={{
                                            height: `${(m.borrowed / peak) * 100}%`,
                                        }}
                                        title={`Borrowed: ${money(m.borrowed)}`}
                                    />
                                </div>
                                <span>{m.label}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="panel repayment-panel">
                    <SectionTitle
                        title="Confirmed repayments"
                        subtitle="Payments in the selected period."
                    />
                    {[
                        {
                            direction: "lent",
                            label: "Received · self-recorded",
                            type: "positive",
                            icon: "down",
                        },
                        {
                            direction: "borrowed",
                            label: "Paid · self-recorded",
                            type: "negative",
                            icon: "up",
                        },
                    ].map((p) => (
                        <div className="repayment-item" key={p.direction}>
                            <span className={`summary-icon ${p.type}`}>
                                <Icon name={p.icon} />
                            </span>
                            <div>
                                <small>{p.label}</small>
                                <strong className={`text-${p.type}`}>
                                    {money(repayments(p.direction))}
                                </strong>
                            </div>
                        </div>
                    ))}
                    <p className="info-note">
                        <Icon name="info" size={16} />
                        Pending evidence is excluded.
                    </p>
                </div>
            </div>
            <div className="insight-card">
                <span className="action-icon">
                    <Icon name="sparkles" />
                </span>
                <div>
                    <h3>Your little financial check-in</h3>
                    <p>
                        {s.peopleOwe
                            ? `You have ${money(s.receivable)} in unpaid balances from ${s.peopleOwe} people.`
                            : "Your receivables are all clear."}{" "}
                        {s.overdue
                            ? `${s.overdue} records are past due.`
                            : "No overdue balances. A good place to be."}{" "}
                        You recorded {money(repayments("lent"))} in repayments
                        received during this period.
                    </p>
                </div>
            </div>
            <div className="panel">
                <SectionTitle
                    title="Records in this period"
                    action={
                        <span className="chip">{selected.length} records</span>
                    }
                />
                <ActivityTable
                    debts={selected}
                    state={state}
                    onSelect={onSelect}
                />
            </div>
        </>
    );
}

export function Settings({
    state,
    profileAvatar,
    demo,
    onSave,
    onSignIn,
    onLogout,
    onReset,
}: {
    state: AppState;
    profileAvatar?: string | null;
    demo: boolean;
    onSave: Save;
    onSignIn: () => void;
    onLogout: () => Promise<void>;
    onReset: () => Promise<void>;
}) {
    const [tab, setTab] = usePageTab(
            ["profile", "payments", "preferences", "account"],
            "profile",
        ),
        [error, setError] = useState("");
    const p = state.profile;
    const photo = useProfilePhoto(p.avatar ?? profileAvatar);
    async function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (photo.reading || photo.error) return;
        const d = new FormData(e.currentTarget);
        setError("");
        try {
            await onSave(
                {
                    ...state,
                    profile: {
                        ...p,
                        name: String(d.get("name")).trim(),
                        displayName: String(d.get("displayName")).trim(),
                        mobile: String(d.get("mobile")).trim(),
                        avatar: photo.avatar,
                    },
                },
                "Profile saved",
            );
        } catch (f) {
            setError((f as Error).message);
        }
    }
    return (
        <>
            <PageHeading
                eyebrow="MAKE YOURSELF AT HOME"
                title="Your account"
                description="The little details that make this space yours."
            />
            <div className="settings-layout">
                <nav className="settings-nav" aria-label="Settings sections">
                    {[
                        { id: "profile", label: "My profile", icon: "user" },
                        {
                            id: "payments",
                            label: "Payment details",
                            icon: "wallet",
                        },
                        {
                            id: "preferences",
                            label: "Preferences & privacy",
                            icon: "settings",
                        },
                        {
                            id: "account",
                            label: "Account & security",
                            icon: "shield",
                        },
                    ].map((t) => (
                        <button
                            key={t.id}
                            className={tab === t.id ? "active" : ""}
                            onClick={() => setTab(t.id)}
                        >
                            <Icon name={t.icon} size={18} />
                            {t.label}
                        </button>
                    ))}
                </nav>
                <div className="panel settings-panel">
                    {(photo.error || error) && (
                        <p role="alert" className="notice error">
                            {photo.error || error}
                        </p>
                    )}
                    {tab === "profile" && (
                        <>
                            <SectionTitle
                                title="A familiar face"
                                subtitle="Update your profile and the photo shown across UtangPH."
                            />
                            <form onSubmit={save}>
                                <div className="profile-avatar-edit">
                                    <Avatar
                                        name={p.displayName}
                                        src={photo.avatar ?? profileAvatar}
                                        profile={{
                                            ...p,
                                            avatar:
                                                photo.avatar ??
                                                profileAvatar ??
                                                undefined,
                                        }}
                                    />
                                    <label className="button secondary">
                                        <Icon name="upload" size={16} />
                                        Change photo
                                        <input
                                            type="file"
                                            name="avatar"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={(e) =>
                                                void photo.select(
                                                    e.target.files?.[0],
                                                )
                                            }
                                        />
                                    </label>
                                    <small>JPG, PNG or WebP · Up to 5 MB</small>
                                    <small>
                                        Your profile photo appears in account
                                        search and shared records.
                                    </small>
                                </div>
                                <div className="form-grid">
                                    <label className="field-label">
                                        Full name
                                        <input
                                            className="field"
                                            name="name"
                                            defaultValue={p.name}
                                            required
                                            maxLength={100}
                                        />
                                    </label>
                                    <label className="field-label">
                                        Display name
                                        <input
                                            className="field"
                                            name="displayName"
                                            defaultValue={p.displayName}
                                            required
                                            maxLength={40}
                                        />
                                    </label>
                                    <label className="field-label">
                                        Account email
                                        <input
                                            className="field"
                                            value={p.email}
                                            disabled
                                        />
                                        <small>
                                            Contact your administrator to change
                                            account email.
                                        </small>
                                    </label>
                                    <label className="field-label">
                                        Mobile number (optional)
                                        <input
                                            className="field"
                                            name="mobile"
                                            defaultValue={p.mobile}
                                            type="tel"
                                            maxLength={20}
                                            pattern="[+0-9 ()-]{7,20}"
                                        />
                                    </label>
                                </div>
                                <div className="form-actions">
                                    <button
                                        className="button primary"
                                        disabled={
                                            photo.reading || !!photo.error
                                        }
                                    >
                                        Save profile
                                        <Icon name="check" size={16} />
                                    </button>
                                </div>
                            </form>
                        </>
                    )}
                    {tab === "payments" && (
                        <>
                            <SectionTitle
                                title="Your preferred way to get paid"
                                subtitle="Private payment instructions. Not independently verified."
                            />
                            {p.paymentMethods?.map((m, i) => (
                                <div className="payment-account" key={i}>
                                    <span
                                        className={`payment-brand ${m.type.toLowerCase()}`}
                                    >
                                        {m.type === "GCash" ? (
                                            "G"
                                        ) : m.type === "Maya" ? (
                                            "m"
                                        ) : (
                                            <Icon name="bank" />
                                        )}
                                    </span>
                                    <div>
                                        <b>{m.type}</b>
                                        <p>{m.name}</p>
                                        <small>{m.account}</small>
                                    </div>
                                    <button
                                        className="icon-button"
                                        aria-label={`Remove ${m.type} details`}
                                        onClick={() => {
                                            if (
                                                window.confirm(
                                                    `Remove these ${m.type} details?`,
                                                )
                                            )
                                                onSave(
                                                    {
                                                        ...state,
                                                        profile: {
                                                            ...p,
                                                            paymentMethods:
                                                                p.paymentMethods!.filter(
                                                                    (_, j) =>
                                                                        j !== i,
                                                                ),
                                                        },
                                                    },
                                                    "Payment details removed",
                                                );
                                        }}
                                    >
                                        <Icon name="trash" size={17} />
                                    </button>
                                </div>
                            ))}
                            <form
                                className="payment-account-form"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const f = e.currentTarget,
                                        d = new FormData(f);
                                    onSave(
                                        {
                                            ...state,
                                            profile: {
                                                ...p,
                                                paymentMethods: [
                                                    ...(p.paymentMethods ?? []),
                                                    {
                                                        type: String(
                                                            d.get("type"),
                                                        ),
                                                        name: String(
                                                            d.get("name"),
                                                        ),
                                                        account: String(
                                                            d.get("account"),
                                                        ),
                                                    },
                                                ],
                                            },
                                        },
                                        "Payment instructions saved",
                                    );
                                    f.reset();
                                }}
                            >
                                <h3>Add payment instructions</h3>
                                <div className="form-grid">
                                    <label className="field-label">
                                        Payment method
                                        <select className="field" name="type">
                                            <option>GCash</option>
                                            <option>Maya</option>
                                            <option>Bank Transfer</option>
                                            <option>Other</option>
                                        </select>
                                    </label>
                                    <label className="field-label">
                                        Account name
                                        <input
                                            className="field"
                                            name="name"
                                            defaultValue={p.name}
                                            required
                                            maxLength={100}
                                        />
                                    </label>
                                    <label className="field-label full-width">
                                        Mobile / account number
                                        <input
                                            className="field"
                                            name="account"
                                            required
                                            maxLength={100}
                                        />
                                    </label>
                                </div>
                                <button className="button primary">
                                    Add payment details
                                </button>
                            </form>
                            <p className="info-note">
                                <Icon name="lock" size={17} />
                                Only visible to you. UtangPH does not hold money
                                or process transfers.
                            </p>
                        </>
                    )}
                    {tab === "preferences" && (
                        <>
                            <SectionTitle
                                title="A space that works for you"
                                subtitle="Simple preferences. Thoughtful defaults."
                            />
                            {[
                                {
                                    key: "reminders",
                                    title: "In-app reminder prompts",
                                    sub: "Show due reminder prompts while the app is open.",
                                },
                                {
                                    key: "weeklyDigest",
                                    title: "Weekly check-in preference",
                                    sub: "Saved for future email digests. Email delivery is not active.",
                                },
                            ].map((t) => (
                                <label className="preference-row" key={t.key}>
                                    <span>
                                        <b>{t.title}</b>
                                        <small>{t.sub}</small>
                                    </span>
                                    <input
                                        type="checkbox"
                                        role="switch"
                                        checked={Boolean(
                                            p.preferences?.[t.key],
                                        )}
                                        onChange={(e) =>
                                            onSave(
                                                {
                                                    ...state,
                                                    profile: {
                                                        ...p,
                                                        preferences: {
                                                            ...p.preferences,
                                                            [t.key]:
                                                                e.target
                                                                    .checked,
                                                        },
                                                    },
                                                },
                                                "Preference saved",
                                            )
                                        }
                                    />
                                </label>
                            ))}
                            <div className="preference-row">
                                <span>
                                    <b>Currency & time zone</b>
                                    <small>
                                        Philippine Peso (₱) · Asia/Manila
                                    </small>
                                </span>
                                <Icon name="globe" size={20} />
                            </div>
                            <div className="info-note">
                                <Icon name="shield" size={17} />
                                Your financial information stays in your private
                                workspace.
                            </div>
                        </>
                    )}
                    {tab === "account" && (
                        <>
                            <SectionTitle
                                title="Your account, thoughtfully protected"
                                subtitle={
                                    demo
                                        ? "You are exploring a separate sample workspace."
                                        : "You are securely signed in to your UtangPH account."
                                }
                            />
                            {demo ? (
                                <button
                                    className="button primary"
                                    onClick={onSignIn}
                                >
                                    Create your own account
                                    <Icon name="arrow" size={16} />
                                </button>
                            ) : (
                                <>
                                    <div className="preference-row">
                                        <span>
                                            <b>Password & recovery</b>
                                            <small>
                                                Receive a secure link to choose
                                                a new password.
                                            </small>
                                        </span>
                                        <button
                                            className="button secondary"
                                            onClick={() => void onReset()}
                                        >
                                            Change password
                                        </button>
                                    </div>
                                    <div className="preference-row">
                                        <span>
                                            <b>End this session</b>
                                            <small>
                                                Sign out of this browser.
                                            </small>
                                        </span>
                                        <button
                                            className="button secondary"
                                            onClick={() => void onLogout()}
                                        >
                                            Sign out
                                        </button>
                                    </div>
                                </>
                            )}
                            <div className="preference-row">
                                <span>
                                    <b>Take your records with you</b>
                                    <small>
                                        Download your complete workspace and
                                        payment history.
                                    </small>
                                </span>
                                <button
                                    className="button secondary"
                                    onClick={() =>
                                        download(
                                            new Blob(
                                                [
                                                    JSON.stringify(
                                                        state,
                                                        null,
                                                        2,
                                                    ),
                                                ],
                                                { type: "application/json" },
                                            ),
                                            `utangph-workspace-${today()}.json`,
                                        )
                                    }
                                >
                                    <Icon name="download" size={16} />
                                    Download
                                </button>
                            </div>
                            {demo ? (
                                <div className="preference-row">
                                    <span>
                                        <b>Reset demo workspace</b>
                                        <small>
                                            Restore the original sample records.
                                            Demo changes will be cleared.
                                        </small>
                                    </span>
                                    <button
                                        className="button danger"
                                        onClick={() => {
                                            if (
                                                window.confirm(
                                                    "Reset the demo and remove all your sample changes?",
                                                )
                                            ) {
                                                localStorage.removeItem(
                                                    "utangph.demo.v1",
                                                );
                                                window.location.reload();
                                            }
                                        }}
                                    >
                                        Reset demo
                                    </button>
                                </div>
                            ) : (
                                <p className="info-note">
                                    <Icon name="mail" size={17} />
                                    Contact your application administrator for
                                    account email changes or deletion requests.
                                    Automated deletion is not available yet.
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>
        </>
    );
}

export function Plus({ onBack }: { onBack: () => void }) {
    return (
        <div className="plus-page">
            <span className="plus-emblem">
                <Icon name="crown" size={36} />
            </span>
            <span className="eyebrow">A LITTLE MORE, WHEN YOU NEED IT</span>
            <h1>
                More clarity.
                <br />
                More peace of mind.
            </h1>
            <p>
                Meet UtangPH <b>Plus.</b> Thoughtful extras to make
                <br />
                sharing life a little simpler.
            </p>
            <span className="coming-soon">IN THE WORKS · COMING SOON</span>
            <div className="plus-features">
                {[
                    {
                        icon: "receipt",
                        title: "Let receipts do the talking",
                        desc: "Receipt scanning assistance for quicker bill splitting.",
                    },
                    {
                        icon: "chart",
                        title: "See a little further",
                        desc: "Deeper insights and more detailed reports.",
                    },
                    {
                        icon: "download",
                        title: "Keep the bigger picture",
                        desc: "Enhanced exports and flexible report formats.",
                    },
                    {
                        icon: "bell",
                        title: "A reminder in your own words",
                        desc: "Custom templates for your everyday.",
                    },
                ].map((f) => (
                    <div key={f.title}>
                        <span className="action-icon">
                            <Icon name={f.icon} />
                        </span>
                        <h3>{f.title}</h3>
                        <p>{f.desc}</p>
                    </div>
                ))}
            </div>
            <div className="plus-free">
                <Icon name="heart" />
                <span>
                    The essentials stay free. Track utang, split bills, manage
                    groups,
                    <br />
                    and record payments without a subscription.
                </span>
            </div>
            <button className="button primary" onClick={onBack}>
                Back to your workspace
                <Icon name="arrow" size={17} />
            </button>
            <small>No subscriptions or payments are being collected.</small>
        </div>
    );
}
export function BillDetail({
    bill,
    state,
    onSelect,
}: {
    bill: Bill;
    state: AppState;
    onSelect: (d: Debt) => void;
}) {
    return (
        <>
            <div className="modal-heading">
                <span className="action-icon">
                    <Icon name="receipt" />
                </span>
                <h2>{bill.title}</h2>
                <p>
                    {formatDate(bill.date)} · {bill.mode} split ·{" "}
                    {bill.participants.length} participants
                </p>
            </div>
            <div className="payment-outstanding">
                <span>Total shared expense</span>
                <strong>{money(bill.result.total)}</strong>
            </div>
            <div className="split-preview">
                <div className="preview-row header">
                    <span>Participant</span>
                    <span>Share</span>
                    <span>Paid initially</span>
                </div>
                {bill.participants.map((p) => (
                    <div className="preview-row" key={p}>
                        <b>{p}</b>
                        <span>{money(bill.result.shares[p])}</span>
                        <span>{money(bill.result.paid[p])}</span>
                    </div>
                ))}
            </div>
            <h3 className="subheading">Original settlement plan</h3>
            {bill.result.transfers.map((t, i) => (
                <div className="transfer-row" key={i}>
                    <span>{t.from}</span>
                    <Icon name="arrow" size={15} />
                    <span>{t.to}</span>
                    <b>{money(t.amount)}</b>
                </div>
            ))}
            <h3 className="subheading">Your payment tracking</h3>
            <ActivityTable
                debts={state.debts.filter((d) => d.billId === bill.id)}
                state={state}
                onSelect={onSelect}
            />
            {bill.attachment && (
                <a
                    className="button secondary"
                    href={bill.attachment.data}
                    download={bill.attachment.name}
                >
                    Download receipt
                </a>
            )}
            <p className="info-note">
                <Icon name="info" size={17} />
                The original plan stays preserved. Outstanding records above
                reflect confirmed repayments.
            </p>
        </>
    );
}
