import { reminderSchedule } from "../../shared/reminders";
import { ChangePinSettings } from "./PinSecurity";
import { DeviceNotifications } from "./DeviceNotifications";
import type { DevicePush } from "./useDevicePush";
import { DebtRow } from "./RecordRow";
import { emptyFilters, filterLedger, filterError } from "./filters";
import { Icon } from "./Icons";
import { AttachmentView, PhotoEditor, exportFile } from "./media";
import {
    TrackerFilters,
    GroupMembers,
    ReportFilters,
    reportRange,
    recordsCsv,
    MonthlyChart,
    ReminderActions,
} from "./parity";
import { useEffect, useState } from "react";
import {
    Alert,
    Image,
    StyleSheet,
    Switch,
    Text,
    View,
    useWindowDimensions,
} from "react-native";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import type { AppState, Bill, Debt, Group } from "../../shared/finance";
import {
    archiveDebt,
    cancelDebt,
    cancelReminder,
    confirmContribution,
    confirmPayment,
    debtOutstanding,
    debtStatus,
    disputePayment,
    formatDate,
    getGoalSummary,
    getSummary,
    groupSummary,
    isOverdue,
    markReminderSent,
    money,
    submittedTotal,
    today,
} from "../../shared/finance";
import type { Workspace } from "./useWorkspace";
import { Avatar } from "./Avatar";
import {
    Badge,
    Button,
    Card,
    Check,
    Choice,
    Disclosure,
    Empty,
    Field,
    Heading,
    Notice,
    ScreenTitle,
    Touch as Pressable,
    colors,
    s,
} from "./ui";
import { radius, space } from "./theme";

export type Page =
    | "home"
    | "tracker"
    | "groups"
    | "reminders"
    | "more"
    | "reports"
    | "settings"
    | "notifications"
    | "plus";
export type Workflow =
    | {
          type:
              "add" | "new-debt" | "split" | "new-group" | "profile" | "search";
      }
    | {
          type: "debt" | "payment" | "edit-debt" | "link" | "bill" | "invite";
          id: string;
      }
    | { type: "reminder"; id?: string }
    | { type: "goal"; groupId: string }
    | { type: "contribution"; groupId: string; goalId: string }
    | { type: "invitation"; token: string };
export type Open = (workflow: Workflow) => void;
type Props = { workspace: Workspace; open: Open };

export { DebtRow } from "./RecordRow";

export function Dashboard({
    workspace,
    open,
    navigate,
}: Props & { navigate: (page: Page, focus?: string) => void }) {
    const { state } = workspace;
    const [balanceVisible, setBalanceVisible] = useState(true);
    const { width, fontScale } = useWindowDimensions();
    const stackedBalance = width < 350 || fontScale > 1.3;
    const balance = (value: number) => (balanceVisible ? money(value) : "••••");
    const totals = getSummary(state);
    const name = state.profile.displayName || state.profile.name || "friend";
    const due = state.debts.filter((d) => isOverdue(d) && !d.archived);
    const scheduled = state.reminders.filter(
        (r) => r.status === "scheduled" && r.date <= today(),
    );
    return (
        <>
            <ScreenTitle
                eyebrow="YOUR OVERVIEW"
                title={`Hello, ${name.split(" ")[0]}.`}
                subtitle="A clear view of what you share."
            />
            <View style={t.balanceCard}>
                <View style={s.between}>
                    <Text style={t.balanceLabel}>NET BALANCE</Text>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                            balanceVisible ? "Hide balances" : "Show balances"
                        }
                        onPress={() => setBalanceVisible(!balanceVisible)}
                        style={t.balanceIcon}
                    >
                        <Icon
                            name={balanceVisible ? "eye" : "eyeOff"}
                            size={21}
                            color={colors.lime}
                        />
                    </Pressable>
                </View>
                <Text
                    style={t.balanceValue}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                    numberOfLines={1}
                >
                    {balance(totals.net)}
                </Text>
                <Text style={t.balanceFoot}>
                    {totals.net >= 0
                        ? "Across your outstanding balances"
                        : "Your outstanding balances to settle"}
                </Text>
                <View style={t.balanceLine} />
                <View
                    style={[
                        t.balanceColumns,
                        stackedBalance && { flexDirection: "column", gap: 16 },
                    ]}
                >
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => navigate("tracker", "lent")}
                        style={s.flex}
                    >
                        <Text style={t.balanceLabel}>↙ OWED TO YOU</Text>
                        <Text
                            style={t.balanceSmall}
                            adjustsFontSizeToFit
                            minimumFontScale={0.55}
                            numberOfLines={1}
                        >
                            {balance(totals.receivable)}
                        </Text>
                        <Text style={t.balanceFoot}>
                            {totals.peopleOwe}{" "}
                            {totals.peopleOwe === 1 ? "person" : "people"}
                        </Text>
                    </Pressable>
                    <View
                        style={[
                            t.balanceDivider,
                            stackedBalance && { width: "100%", height: 1 },
                        ]}
                    />
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => navigate("tracker", "borrowed")}
                        style={s.flex}
                    >
                        <Text style={t.balanceLabel}>↗ YOU OWE</Text>
                        <Text
                            style={t.balanceSmall}
                            adjustsFontSizeToFit
                            minimumFontScale={0.55}
                            numberOfLines={1}
                        >
                            {balance(totals.payable)}
                        </Text>
                        <Text style={t.balanceFoot}>
                            {totals.peopleOwed}{" "}
                            {totals.peopleOwed === 1 ? "person" : "people"}
                        </Text>
                    </Pressable>
                </View>
            </View>
            <View style={t.quickActions}>
                {[
                    {
                        title: "Add utang",
                        icon: "plus",
                        workflow: { type: "new-debt" },
                    },
                    {
                        title: "Split a bill",
                        icon: "split",
                        workflow: { type: "split" },
                    },
                    {
                        title: "Remind",
                        icon: "bell",
                        workflow: { type: "reminder" },
                    },
                ].map((item) => (
                    <Pressable
                        accessibilityRole="button"
                        key={item.title}
                        accessibilityLabel={item.title}
                        onPress={() => open(item.workflow as Workflow)}
                        style={({ pressed }) => [
                            t.quickAction,
                            pressed && s.dim,
                        ]}
                    >
                        <View style={t.quickIcon}>
                            <Icon name={item.icon} size={24} />
                        </View>
                        <Text style={t.quickLabel}>{item.title}</Text>
                    </Pressable>
                ))}
            </View>
            {state.profile.preferences?.reminders !== false &&
                (due.length > 0 || scheduled.length > 0) && (
                    <Pressable
                        accessibilityRole="button"
                        onPress={() => navigate("reminders")}
                        style={t.nudge}
                    >
                        <Icon name="bell" size={24} color={colors.amber} />
                        <View style={s.flex}>
                            <Text style={s.bold}>
                                A gentle nudge goes a long way
                            </Text>
                            <Text style={s.caption}>
                                {due.length} overdue{" "}
                                {due.length === 1 ? "balance" : "balances"} ·{" "}
                                {scheduled.length} reminders ready
                            </Text>
                        </View>
                        <Icon name="arrow" />
                    </Pressable>
                )}
            <Heading
                title="Recent activity"
                action="View all →"
                onAction={() => navigate("tracker")}
            />
            <Card>
                {state.debts.filter((d) => !d.archived).length ? (
                    state.debts
                        .filter((d) => !d.archived)
                        .slice(0, 5)
                        .map((debt) => (
                            <DebtRow
                                key={debt.id}
                                debt={debt}
                                onPress={() =>
                                    open({ type: "debt", id: debt.id })
                                }
                            />
                        ))
                ) : (
                    <Empty
                        title="A fresh start"
                        description="Add an utang or split your first bill. Your balances will find a home here."
                        action="+ Add your first utang"
                        onAction={() => open({ type: "new-debt" })}
                    />
                )}
            </Card>
            <Heading
                title="Your circles"
                subtitle="A shared plan for every part of life."
                action="View groups →"
                onAction={() => navigate("groups")}
            />
            {state.groups.length ? (
                state.groups.slice(0, 2).map((group) => (
                    <Pressable
                        key={group.id}
                        accessibilityRole="button"
                        onPress={() => navigate("groups", group.id)}
                    >
                        <GroupCard state={state} group={group} />
                    </Pressable>
                ))
            ) : (
                <Card>
                    <Text style={s.body}>
                        Trips, housemates, and everything in between. Keep
                        shared expenses together.
                    </Text>
                    <Button
                        title="+ Create a group"
                        secondary
                        onPress={() => open({ type: "new-group" })}
                    />
                </Card>
            )}
            <View style={t.footnote}>
                <Text style={s.caption}>Made for the way we share.</Text>
                <Text style={[s.caption, { color: colors.teal }]}>
                    Clear records. Stronger connections.
                </Text>
            </View>
        </>
    );
}

export function Tracker({
    workspace,
    open,
    initialDirection = "all",
}: Props & { initialDirection?: string }) {
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState("all");
    const [direction, setDirection] = useState(initialDirection);
    const [filters, setFilters] = useState({ ...emptyFilters });
    const error = filterError(filters);
    const debts = error
        ? []
        : filterLedger(
              workspace.state.debts,
              query,
              filter,
              direction,
              filters,
          );
    return (
        <>
            <ScreenTitle
                eyebrow="YOUR BALANCES"
                title="Utang tracker"
                subtitle="Every record, from lending to settling up."
            />
            <Button
                title="+ Add utang"
                onPress={() => open({ type: "new-debt" })}
            />
            <Field
                label="Search records"
                icon="search"
                value={query}
                onChangeText={setQuery}
                placeholder="A name or a memory…"
                autoCorrect={false}
            />
            <Choice
                segmented
                value={direction}
                onChange={setDirection}
                options={[
                    { value: "all", label: "All balances" },
                    { value: "lent", label: "They owe me" },
                    { value: "borrowed", label: "I owe them" },
                ]}
            />
            <Choice
                label="Status"
                horizontal
                value={filter}
                onChange={setFilter}
                options={[
                    { value: "all", label: "All" },
                    { value: "overdue", label: "Overdue" },
                    { value: "pending", label: "Pending" },
                    { value: "partial", label: "Partially paid" },
                    { value: "paid", label: "Settled" },
                    { value: "shared", label: "Shared" },
                    { value: "archived", label: "Archived" },
                ]}
            />
            <TrackerFilters value={filters} onChange={setFilters} />
            <Notice error>{error}</Notice>
            <Button
                title="Split a bill"
                icon="split"
                secondary
                onPress={() => open({ type: "split" })}
            />
            <Button
                title="Export these records"
                icon="download"
                secondary
                onPress={() =>
                    void exportFile(
                        `utangph-records-${today()}.csv`,
                        recordsCsv(debts),
                        "text/csv",
                    ).catch((e) => workspace.setError(describeError(e)))
                }
            />
            <Text style={s.caption}>
                {debts.length} {debts.length === 1 ? "record" : "records"}
            </Text>
            <Card>
                {debts.length ? (
                    debts.map((d) => (
                        <DebtRow
                            key={d.id}
                            debt={d}
                            onPress={() => open({ type: "debt", id: d.id })}
                        />
                    ))
                ) : (
                    <Empty
                        title={
                            query || filter !== "all"
                                ? "No matching records"
                                : "A clean slate"
                        }
                        description={
                            query || filter !== "all"
                                ? "Try another search or filter."
                                : "Record what you lend or borrow, and keep the details close."
                        }
                    />
                )}
            </Card>
        </>
    );
}

export function GroupCard({ state, group }: { state: AppState; group: Group }) {
    const total = groupSummary(state, group.id);
    return (
        <Card>
            <View style={s.row}>
                {group.image ? (
                    <Image
                        source={{ uri: group.image }}
                        accessibilityLabel={`${group.name} photo`}
                        style={{ width: 46, height: 46, borderRadius: 14 }}
                    />
                ) : (
                    <View style={t.groupMark}>
                        <Icon
                            name={
                                group.category === "Travel"
                                    ? "beach"
                                    : group.category === "Home"
                                      ? "home"
                                      : "groups"
                            }
                            size={23}
                        />
                    </View>
                )}
                <View style={s.flex}>
                    <Text style={s.h2}>{group.name}</Text>
                    <Text style={s.caption}>
                        {group.category} · {group.members.length} members
                    </Text>
                </View>
                <Icon name="arrow" />
            </View>
            {!!group.description && (
                <Text style={s.body}>{group.description}</Text>
            )}
            <View style={s.line} />
            <View style={s.between}>
                <Text style={s.caption}>Total expenses</Text>
                <Text style={s.bold}>{money(total.expenseTotal)}</Text>
            </View>
            <View style={s.between}>
                <Text style={s.caption}>
                    {total.net >= 0 ? "You are owed" : "You owe"}
                </Text>
                <Text
                    style={[
                        s.bold,
                        { color: total.net >= 0 ? colors.teal : colors.red },
                    ]}
                >
                    {money(Math.abs(total.net))}
                </Text>
            </View>
        </Card>
    );
}

export function Groups({
    workspace,
    open,
    groupId,
    selectGroup,
}: Props & {
    groupId: string | null;
    selectGroup: (id: string | null) => void;
}) {
    const { state } = workspace;
    const group = state.groups.find((g) => g.id === groupId);
    if (!group)
        return (
            <>
                <ScreenTitle
                    eyebrow="BETTER TOGETHER"
                    title="Your groups"
                    subtitle="Shared expenses, neatly in one place."
                />
                <Button
                    title="+ Create a group"
                    onPress={() => open({ type: "new-group" })}
                />
                {state.groups.length ? (
                    state.groups.map((g) => (
                        <Pressable
                            accessibilityRole="button"
                            key={g.id}
                            onPress={() => selectGroup(g.id)}
                        >
                            <GroupCard state={state} group={g} />
                        </Pressable>
                    ))
                ) : (
                    <Card>
                        <Empty
                            title="Find your circle"
                            description="Create a group for housemates, trips, or the people you share life with."
                        />
                    </Card>
                )}
                <Heading
                    title="Your bill splits"
                    action="+ Split bill"
                    onAction={() => open({ type: "split" })}
                />
                {state.bills.map((bill) => (
                    <BillRow key={bill.id} bill={bill} open={open} />
                ))}
            </>
        );
    const total = groupSummary(state, group.id);
    const bills = state.bills.filter((bill) => bill.groupId === group.id);
    return (
        <>
            <Button
                title="← All groups"
                secondary
                compact
                onPress={() => selectGroup(null)}
            />
            <GroupCard group={group} state={state} />
            <Card>
                <Text style={s.eyebrow}>YOUR GROUP BALANCE</Text>
                <Text style={s.h1}>{money(total.net)}</Text>
                <Text style={s.body}>{group.members.join(" · ")}</Text>
            </Card>
            <Button
                title="Split a bill"
                onPress={() => open({ type: "split" })}
            />
            <GroupMembers workspace={workspace} group={group} open={open} />
            <Heading
                title="Contribution goals"
                action="+ Add goal"
                onAction={() => open({ type: "goal", groupId: group.id })}
            />
            {group.goals.length ? (
                group.goals.map((goal) => {
                    const progress = getGoalSummary(goal);
                    return (
                        <Card key={goal.id}>
                            <Heading
                                title={goal.title}
                                subtitle={
                                    goal.deadline
                                        ? `By ${formatDate(goal.deadline)}`
                                        : "One contribution at a time."
                                }
                            />
                            <View style={s.between}>
                                <Text style={s.h2}>
                                    {money(progress.confirmed)}
                                </Text>
                                <Text style={s.caption}>
                                    of {money(goal.target)}
                                </Text>
                            </View>
                            <View
                                accessibilityRole="progressbar"
                                accessibilityValue={{
                                    min: 0,
                                    max: 100,
                                    now: Math.round(progress.progress),
                                }}
                                style={t.progress}
                            >
                                <View
                                    style={[
                                        t.progressFill,
                                        { width: `${progress.progress}%` },
                                    ]}
                                />
                            </View>
                            <Text style={s.caption}>
                                {money(progress.pledged)} pledged ·{" "}
                                {money(progress.remaining)} to go
                            </Text>
                            {goal.contributions.map((contribution) => (
                                <View key={contribution.id} style={s.stack}>
                                    <View style={s.between}>
                                        <View>
                                            <Text style={s.bold}>
                                                {contribution.person} ·{" "}
                                                {money(contribution.amount)}
                                            </Text>
                                            <Text style={s.caption}>
                                                {formatDate(contribution.date)}
                                            </Text>
                                        </View>
                                        <Badge label={contribution.status} />
                                    </View>
                                    {contribution.status === "pledged" && (
                                        <Button
                                            title={`Confirm ${contribution.person}’s contribution`}
                                            compact
                                            secondary
                                            disabled={workspace.busy}
                                            onPress={() => {
                                                void workspace.save(
                                                    confirmContribution(
                                                        state,
                                                        group.id,
                                                        goal.id,
                                                        contribution.id,
                                                    ),
                                                    "Contribution confirmed",
                                                );
                                            }}
                                        />
                                    )}
                                </View>
                            ))}
                            <Button
                                title="+ Record contribution"
                                secondary
                                onPress={() =>
                                    open({
                                        type: "contribution",
                                        groupId: group.id,
                                        goalId: goal.id,
                                    })
                                }
                            />
                        </Card>
                    );
                })
            ) : (
                <Text style={s.body}>
                    Save up for something together. Add a goal to track
                    contributions and pledges.
                </Text>
            )}
            <Heading title="Bills in this group" />
            {bills.length ? (
                bills.map((bill) => (
                    <BillRow key={bill.id} bill={bill} open={open} />
                ))
            ) : (
                <Text style={s.body}>No bills in this group yet.</Text>
            )}
            <Heading title="Group balances" />
            {state.debts
                .filter((d) => d.groupId === group.id && !d.archived)
                .map((debt) => (
                    <DebtRow
                        key={debt.id}
                        debt={debt}
                        onPress={() => open({ type: "debt", id: debt.id })}
                    />
                ))}
        </>
    );
}

function BillRow({ bill, open }: { bill: Bill; open: Open }) {
    return (
        <Pressable
            accessibilityRole="button"
            onPress={() => open({ type: "bill", id: bill.id })}
        >
            <Card>
                <View style={s.between}>
                    <View style={s.flex}>
                        <Text style={s.bold}>{bill.title}</Text>
                        <Text style={s.caption}>
                            {bill.participants.length} people ·{" "}
                            {formatDate(bill.date)}
                        </Text>
                    </View>
                    <Text style={s.bold}>{money(bill.result.total)}</Text>
                    <Icon name="arrow" />
                </View>
            </Card>
        </Pressable>
    );
}
export function BillDetail({ bill, workspace, open }: Props & { bill: Bill }) {
    return (
        <>
            <Card>
                <Text style={s.eyebrow}>THE LITTLE DETAILS</Text>
                <Text style={s.h1}>{money(bill.result.total)}</Text>
                <Text style={s.body}>
                    {bill.title} · {formatDate(bill.date)}
                </Text>
                <Text style={s.caption}>
                    {bill.mode} split · {bill.participants.length} participants
                </Text>
            </Card>
            <Heading title="Everyone’s share" />
            <Card>
                {Object.entries(bill.result.shares).map(([person, amount]) => (
                    <View key={person} style={s.between}>
                        <Text style={s.bold}>{person}</Text>
                        <Text style={s.body}>{money(amount)}</Text>
                    </View>
                ))}
            </Card>
            <Heading title="Who paid" />
            <Card>
                {Object.entries(bill.result.paid)
                    .filter(([, v]) => v > 0)
                    .map(([p, v]) => (
                        <View style={s.between} key={p}>
                            <Text style={s.bold}>{p}</Text>
                            <Text style={s.body}>{money(v)}</Text>
                        </View>
                    ))}
            </Card>
            <Heading title="Original settlement plan" />
            <Text style={s.caption}>
                These original shares stay preserved. The linked records below
                reflect confirmed repayments.
            </Text>
            <Card>
                {bill.result.transfers.length ? (
                    bill.result.transfers.map((transfer, i) => (
                        <View key={i} style={s.between}>
                            <Text style={[s.body, s.flex]}>
                                {transfer.from} → {transfer.to}
                            </Text>
                            <Text style={s.bold}>{money(transfer.amount)}</Text>
                        </View>
                    ))
                ) : (
                    <Text style={s.body}>Everyone is already even.</Text>
                )}
            </Card>
            {bill.items?.length ? (
                <Card>
                    <Heading title="Bill items" />
                    {bill.items.map((item, i) => (
                        <View key={item.id ?? i}>
                            <Text style={s.bold}>
                                {item.name} · {money(item.amount)}
                            </Text>
                            <Text style={s.caption}>
                                {item.participants.join(", ")}
                            </Text>
                        </View>
                    ))}
                </Card>
            ) : null}
            {!!bill.notes && <Text style={s.body}>{bill.notes}</Text>}
            {bill.attachment && <AttachmentView attachment={bill.attachment} />}
            <Heading title="Your linked records" />
            {workspace.state.debts
                .filter((d) => d.billId === bill.id)
                .map((debt) => (
                    <DebtRow
                        debt={debt}
                        key={debt.id}
                        onPress={() => open({ type: "debt", id: debt.id })}
                    />
                ))}
        </>
    );
}

export function DebtDetail({ debt, workspace, open }: Props & { debt: Debt }) {
    const { user } = useAuth();
    const [agree, setAgree] = useState(false);
    const [localError, setLocalError] = useState("");
    const shared = workspace.debts.find((d) => d.id === debt.shared?.id);
    const sourceProposal = workspace.debts.find(
        (d) =>
            d.source_record_id === debt.id &&
            (d.status === "pending" || d.source_linked_at),
    );
    const creditor = shared?.creditor.id === user?.id;
    const outstanding = debtOutstanding(debt);
    function personal(action: () => AppState, message: string) {
        try {
            setLocalError("");
            void workspace.save(action(), message);
        } catch (failure) {
            setLocalError(describeError(failure));
        }
    }
    const respond = (action: string) => {
        if (shared)
            void workspace.mutate(
                `/debts/${shared.id}/response`,
                { action },
                action === "accept"
                    ? "Debt accepted in both ledgers"
                    : "Proposal updated",
            );
    };
    return (
        <>
            <View
                style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}
            >
                <Avatar name={debt.person} src={debt.avatar} large />
                <Text style={s.h2}>{debt.person}</Text>
                <Text style={s.body}>{debt.description}</Text>
                <Text
                    style={[
                        s.h1,
                        {
                            fontSize: 38,
                            color:
                                debt.direction === "lent"
                                    ? colors.teal
                                    : colors.red,
                        },
                    ]}
                >
                    {money(
                        shared?.status === "pending"
                            ? debt.amount
                            : outstanding,
                    )}
                </Text>
                <Text style={s.caption}>
                    {shared?.status === "pending"
                        ? "Proposed amount · awaiting agreement"
                        : debt.direction === "lent"
                          ? "Still owed to you"
                          : "Still to settle"}
                </Text>
                <Badge label={debtStatus(debt)} />
            </View>
            <Notice error>{localError || workspace.error}</Notice>
            {sourceProposal && (
                <>
                    <Notice>
                        This personal balance is reserved by an account
                        proposal. Resolve that proposal before changing the
                        original record.
                    </Notice>
                    <Button
                        title="View account proposal"
                        secondary
                        onPress={() =>
                            open({
                                type: "debt",
                                id: `linked-${sourceProposal.id}`,
                            })
                        }
                    />
                </>
            )}
            <Card>
                <View style={s.between}>
                    <Text style={s.body}>Original amount</Text>
                    <Text style={s.bold}>{money(debt.amount)}</Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Transaction</Text>
                    <Text style={s.bold}>{formatDate(debt.date)}</Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Due date</Text>
                    <Text style={s.bold}>{formatDate(debt.dueDate)}</Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Record type</Text>
                    <Text style={s.bold}>
                        {debt.shared ? "Shared account" : "Personal"}
                    </Text>
                </View>
                {shared && (
                    <>
                        <View style={s.line} />
                        <Text style={s.caption}>
                            Creditor: {shared.creditor.display_name}
                        </Text>
                        <Text style={s.caption}>
                            Debtor: {shared.debtor.display_name}
                        </Text>
                    </>
                )}
                {!!debt.notes && <Text style={s.body}>{debt.notes}</Text>}
            </Card>
            {shared?.status === "pending" && shared.creator_id !== user?.id && (
                <>
                    <Notice>
                        Review both people, the amount, and the dates. Accepting
                        adds this balance to both accounts.
                    </Notice>
                    <Check
                        label="I recognize this account and agree to these debt terms."
                        checked={agree}
                        onChange={setAgree}
                    />
                    <Button
                        title="Accept proposal"
                        disabled={!agree}
                        busy={workspace.busy}
                        onPress={() => respond("accept")}
                    />
                    <Button
                        title="Decline proposal"
                        secondary
                        disabled={workspace.busy}
                        onPress={() => respond("reject")}
                    />
                </>
            )}
            {outstanding > 0 &&
                !sourceProposal &&
                (!shared || shared.status === "acknowledged") &&
                !debt.archived && (
                    <>
                        <Button
                            title={
                                debt.shared && debt.direction === "borrowed"
                                    ? "Submit a payment"
                                    : "Record a payment"
                            }
                            disabled={
                                workspace.busy ||
                                outstanding <= submittedTotal(debt)
                            }
                            onPress={() =>
                                open({ type: "payment", id: debt.id })
                            }
                        />
                        <Button
                            title="Set a friendly reminder"
                            secondary
                            onPress={() =>
                                open({ type: "reminder", id: debt.id })
                            }
                        />
                    </>
                )}
            <Heading title="Payment history" />
            {debt.payments.length ? (
                debt.payments.map((payment) => (
                    <Card key={payment.id}>
                        <View style={s.between}>
                            <View>
                                <Text style={s.h2}>
                                    {money(payment.amount)}
                                </Text>
                                <Text style={s.caption}>
                                    {payment.method} ·{" "}
                                    {formatDate(payment.date)}
                                </Text>
                            </View>
                            <Badge label={payment.status} />
                        </View>
                        {payment.reference && (
                            <Text style={s.caption}>
                                Reference: {payment.reference}
                            </Text>
                        )}
                        {payment.attachment && (
                            <AttachmentView attachment={payment.attachment} />
                        )}
                        {payment.status === "submitted" &&
                            (!shared || creditor) && (
                                <>
                                    <Button
                                        title="Confirm receipt"
                                        secondary
                                        compact
                                        disabled={workspace.busy}
                                        onPress={() =>
                                            shared
                                                ? void workspace.mutate(
                                                      `/debts/${shared.id}/payments/${payment.id}/review`,
                                                      { action: "confirm" },
                                                      "Payment confirmed",
                                                  )
                                                : personal(
                                                      () =>
                                                          confirmPayment(
                                                              workspace.state,
                                                              debt.id,
                                                              payment.id,
                                                          ),
                                                      "Payment confirmed",
                                                  )
                                        }
                                    />
                                    <Button
                                        title="Dispute payment"
                                        danger
                                        compact
                                        disabled={workspace.busy}
                                        onPress={() =>
                                            shared
                                                ? void workspace.mutate(
                                                      `/debts/${shared.id}/payments/${payment.id}/review`,
                                                      { action: "dispute" },
                                                      "Payment disputed",
                                                  )
                                                : personal(
                                                      () =>
                                                          disputePayment(
                                                              workspace.state,
                                                              debt.id,
                                                              payment.id,
                                                          ),
                                                      "Payment disputed",
                                                  )
                                        }
                                    />
                                </>
                            )}
                    </Card>
                ))
            ) : (
                <Text style={s.body}>No payments recorded yet.</Text>
            )}
            {!shared && !sourceProposal && !debt.archived && (
                <>
                    <Button
                        title="Edit record"
                        secondary
                        disabled={workspace.busy}
                        onPress={() => open({ type: "edit-debt", id: debt.id })}
                    />
                    {outstanding > 0 && workspace.sharingAvailable && (
                        <>
                            <Button
                                title="Link to a registered account"
                                secondary
                                onPress={() =>
                                    open({ type: "link", id: debt.id })
                                }
                            />
                            <Button
                                title="Invite an unregistered person"
                                secondary
                                onPress={() =>
                                    open({ type: "invite", id: debt.id })
                                }
                            />
                        </>
                    )}
                    {outstanding === 0 && (
                        <Button
                            title="Archive record"
                            secondary
                            disabled={workspace.busy}
                            onPress={() =>
                                personal(
                                    () => archiveDebt(workspace.state, debt.id),
                                    "Record archived",
                                )
                            }
                        />
                    )}
                </>
            )}
            {debt.status !== "cancelled" &&
                !sourceProposal &&
                !debt.archived &&
                (!shared ||
                    (shared.status === "pending" &&
                        shared.creator_id === user?.id) ||
                    (shared.status === "acknowledged" && creditor)) && (
                    <Button
                        title="Cancel debt"
                        danger
                        disabled={workspace.busy}
                        onPress={() =>
                            Alert.alert(
                                "Cancel this debt?",
                                "This closes the outstanding balance and preserves its history.",
                                [
                                    { text: "Keep record", style: "cancel" },
                                    {
                                        text: "Cancel debt",
                                        style: "destructive",
                                        onPress: () =>
                                            shared
                                                ? respond("cancel")
                                                : personal(
                                                      () =>
                                                          cancelDebt(
                                                              workspace.state,
                                                              debt.id,
                                                          ),
                                                      "Debt cancelled",
                                                  ),
                                    },
                                ],
                            )
                        }
                    />
                )}
            {debt.attachment && <AttachmentView attachment={debt.attachment} />}
            {debt.history?.length ? (
                <Card>
                    <Heading title="Record history" />
                    {debt.history.map((entry, i) => (
                        <View key={i}>
                            <Text style={s.caption}>
                                {formatDate(entry.date)}
                            </Text>
                            <Text style={s.body}>{entry.message}</Text>
                        </View>
                    ))}
                </Card>
            ) : null}
            {shared?.source_record_id &&
                (() => {
                    const source = workspace.sourceRecords?.find(
                        (record) => record.id === shared.source_record_id,
                    );
                    return source ? (
                        <Card>
                            <Heading title="Original private record and earlier history" />
                            <Text style={s.bold}>
                                {source.person} · Original{" "}
                                {money(source.amount)}
                            </Text>
                            {source.notes && (
                                <Text style={s.body}>{source.notes}</Text>
                            )}
                            {source.payments.map((payment) => (
                                <View key={payment.id}>
                                    <Text style={s.body}>
                                        {formatDate(payment.date)} ·{" "}
                                        {money(payment.amount)} ·{" "}
                                        {payment.status}
                                    </Text>
                                    {payment.attachment && (
                                        <AttachmentView
                                            attachment={payment.attachment}
                                        />
                                    )}
                                </View>
                            ))}
                            {source.history?.map((entry, i) => (
                                <Text style={s.caption} key={i}>
                                    {formatDate(entry.date)} · {entry.message}
                                </Text>
                            ))}
                            {source.attachment && (
                                <AttachmentView
                                    attachment={source.attachment}
                                />
                            )}
                        </Card>
                    ) : null;
                })()}
        </>
    );
}

export function Reminders({ workspace, open }: Props) {
    const [filter, setFilter] = useState("scheduled");
    const [deliveredDrafts, setDeliveredDrafts] = useState(new Set<string>());
    const reminders = workspace.state.reminders
        .filter((r) => filter === "all" || r.status === filter)
        .sort(
            (a, b) =>
                Date.parse(b.sentAt ?? b.scheduledAt ?? b.date) -
                Date.parse(a.sentAt ?? a.scheduledAt ?? a.date),
        );
    return (
        <>
            <ScreenTitle
                eyebrow="STAY ON TRACK"
                title="Reminders"
                subtitle="A thoughtful nudge, right when it matters."
            />
            <Button
                title="+ Create a reminder"
                onPress={() => open({ type: "reminder" })}
            />
            <Choice
                value={filter}
                onChange={setFilter}
                options={[
                    { value: "scheduled", label: "Scheduled" },
                    { value: "sent", label: "Sent" },
                    { value: "cancelled", label: "Cancelled" },
                    { value: "all", label: "All reminders" },
                ]}
            />
            {reminders.length ? (
                reminders.map((reminder) => (
                    <Card key={reminder.id}>
                        <View style={s.between}>
                            <View style={s.flex}>
                                <Text style={s.h2}>{reminder.person}</Text>
                                <Text style={s.caption}>
                                    {reminder.serverId
                                        ? reminderSchedule(reminder)
                                        : formatDate(reminder.date)}
                                    {!reminder.serverId &&
                                    reminder.status === "scheduled" &&
                                    reminder.date <= today()
                                        ? " · Ready today"
                                        : ""}
                                </Text>
                            </View>
                            <Badge label={reminder.status} />
                        </View>
                        <Text style={s.bold}>{reminder.title}</Text>
                        {reminder.serverId &&
                            reminder.status === "scheduled" && (
                                <Text style={s.caption}>
                                    Automatic delivery
                                    {reminder.availableAt &&
                                    reminder.scheduledAt &&
                                    reminder.availableAt > reminder.scheduledAt
                                        ? " · Waiting for the one-hour reminder limit"
                                        : ""}
                                </Text>
                            )}
                        {reminder.cancelReason === "debt_unavailable" && (
                            <Text style={s.caption}>
                                Cancelled because the debt is settled, inactive,
                                or an account is no longer verified.
                            </Text>
                        )}
                        {!!reminder.message && (
                            <Text style={s.body}>{reminder.message}</Text>
                        )}
                        <Text style={s.caption}>
                            {reminder.account
                                ? "Account reminder"
                                : "Personal reminder"}
                        </Text>
                        {reminder.debtId && (
                            <Button
                                title="Open linked record"
                                secondary
                                compact
                                onPress={() =>
                                    open({ type: "debt", id: reminder.debtId! })
                                }
                            />
                        )}
                        <ReminderActions
                            workspace={workspace}
                            reminder={reminder}
                            onDelivered={() =>
                                setDeliveredDrafts(
                                    (ids) => new Set([...ids, reminder.id]),
                                )
                            }
                        />
                        {reminder.status === "scheduled" && (
                            <>
                                {!reminder.account && (
                                    <Button
                                        title="Mark as done"
                                        secondary
                                        compact
                                        disabled={workspace.busy}
                                        onPress={() =>
                                            void workspace.save(
                                                markReminderSent(
                                                    workspace.state,
                                                    reminder.id,
                                                ),
                                                "Reminder marked as done",
                                            )
                                        }
                                    />
                                )}
                                {!reminder.serverId && (
                                    <Button
                                        title="Cancel reminder"
                                        danger
                                        compact
                                        disabled={
                                            workspace.busy ||
                                            deliveredDrafts.has(reminder.id)
                                        }
                                        onPress={() => {
                                            void workspace.save(
                                                cancelReminder(
                                                    workspace.state,
                                                    reminder.id,
                                                ),
                                                "Reminder cancelled",
                                            );
                                        }}
                                    />
                                )}
                            </>
                        )}
                    </Card>
                ))
            ) : (
                <Card>
                    <Empty
                        title="All quiet here"
                        description="Schedule a personal reminder or send a message about an accepted shared debt."
                    />
                </Card>
            )}
        </>
    );
}

export function Notifications({
    workspace,
    open,
    navigate,
}: Props & { navigate: (page: Page, focus?: string) => void }) {
    const notifications = workspace.state.notifications;
    return (
        <>
            <ScreenTitle
                eyebrow="STAY IN THE LOOP"
                title="Notifications"
                subtitle="Payments, reminders, and updates in one place."
            />
            <Heading
                title={`${notifications.filter((notice) => !notice.read).length} unread`}
                action="Read all"
                onAction={() => {
                    void workspace.readNotifications(
                        notifications.filter((n) => !n.read).map((n) => n.id),
                    );
                }}
            />
            {notifications.length ? (
                notifications.map((notice) => (
                    <Pressable
                        accessibilityRole="button"
                        key={notice.id}
                        onPress={() => {
                            if (!notice.read)
                                void workspace.readNotifications([notice.id]);
                            if (notice.debtId)
                                open({ type: "debt", id: notice.debtId });
                            else if (notice.groupId)
                                navigate("groups", notice.groupId);
                            else if (notice.type === "reminder")
                                navigate("reminders");
                        }}
                    >
                        <Card highlight={!notice.read}>
                            <View style={s.row}>
                                <View style={s.menuIcon}>
                                    <Icon
                                        name={
                                            notice.type === "payment"
                                                ? "wallet"
                                                : notice.type === "group"
                                                  ? "groups"
                                                  : "bell"
                                        }
                                    />
                                </View>
                                {!notice.read && <View style={t.unreadDot} />}
                                <Text style={[s.bold, s.flex]}>
                                    {notice.title}
                                </Text>
                            </View>
                            <Text style={s.body}>{notice.message}</Text>
                            <Text style={s.caption}>
                                {formatDate(notice.date)}
                                {!notice.read ? " · Unread" : ""}
                            </Text>
                            {notice.context && (
                                <Text style={s.caption}>{notice.context}</Text>
                            )}
                        </Card>
                    </Pressable>
                ))
            ) : (
                <Card>
                    <Empty
                        icon="bell"
                        title="You’re all caught up"
                        description="Debt proposals, payments, and account reminders will appear here."
                    />
                </Card>
            )}
        </>
    );
}

export function Reports({
    workspace,
    open,
}: {
    workspace: Workspace;
    open: Open;
}) {
    const [period, setPeriod] = useState("month");
    const [group, setGroup] = useState("all");
    const [customFrom, setCustomFrom] = useState("");
    const [customTo, setCustomTo] = useState("");
    const now = today();
    const { from, to } = reportRange(period, now, customFrom, customTo);
    const rangeError = filterError({ ...emptyFilters, from, to });
    const inPeriod = (date: string) =>
        !rangeError && (!from || date >= from) && (!to || date <= to);
    const ledger = workspace.state.debts.filter(
        (d) => group === "all" || d.groupId === group,
    );
    const state = {
        ...workspace.state,
        debts: ledger.filter((d) => inPeriod(d.date)),
        bills: workspace.state.bills.filter(
            (b) => (group === "all" || b.groupId === group) && inPeriod(b.date),
        ),
    };
    const summary = getSummary({ ...workspace.state, debts: ledger });
    const payments = ledger.flatMap((d) =>
        d.payments
            .filter((p) => p.status === "confirmed" && inPeriod(p.date))
            .map((p) => ({ ...p, direction: d.direction })),
    );
    const categories = state.groups
        .map((g) => ({
            name: g.name,
            amount: state.bills
                .filter((b) => b.groupId === g.id)
                .reduce((sum, b) => sum + b.result.total, 0),
        }))
        .filter((g) => g.amount > 0);
    const largest = Math.max(1, ...categories.map((g) => g.amount));
    const csv = () => {
        void exportFile(
            `utangph-records-${now}.csv`,
            recordsCsv(state.debts),
            "text/csv",
        ).catch((failure) => workspace.setError(describeError(failure)));
    };
    return (
        <>
            <ScreenTitle
                eyebrow="THE BIGGER PICTURE"
                title="Reports & insights"
                subtitle="Understand your balances and shared spending."
            />
            <ReportFilters
                state={workspace.state}
                period={period}
                setPeriod={setPeriod}
                group={group}
                setGroup={setGroup}
                from={customFrom}
                setFrom={setCustomFrom}
                to={customTo}
                setTo={setCustomTo}
            />
            <Notice error>{rangeError}</Notice>
            <Text style={s.caption}>
                Current balances for the selected group. Repayments and original
                records follow the selected period.
            </Text>
            <MonthlyChart debts={state.debts} />
            <Card>
                <Text style={s.caption}>OWED TO YOU</Text>
                <Text style={[s.h1, { color: colors.teal }]}>
                    {money(summary.receivable)}
                </Text>
                <View style={s.line} />
                <Text style={s.caption}>YOU OWE</Text>
                <Text style={[s.h1, { color: colors.red }]}>
                    {money(summary.payable)}
                </Text>
            </Card>
            <Card>
                <View style={s.between}>
                    <Text style={s.body}>Net balance</Text>
                    <Text style={s.h2}>{money(summary.net)}</Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Confirmed payments</Text>
                    <Text style={s.bold}>
                        {money(payments.reduce((sum, p) => sum + p.amount, 0))}
                    </Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Bill expenses</Text>
                    <Text style={s.bold}>
                        {money(
                            state.bills.reduce(
                                (sum, b) => sum + b.result.total,
                                0,
                            ),
                        )}
                    </Text>
                </View>
                <View style={s.between}>
                    <Text style={s.body}>Overdue records</Text>
                    <Text style={s.bold}>{summary.overdue}</Text>
                </View>
            </Card>
            <Card>
                {["lent", "borrowed"].map((direction) => (
                    <View key={direction} style={s.between}>
                        <Text style={s.body}>
                            {direction === "lent"
                                ? "Repayments received"
                                : "Repayments paid"}
                        </Text>
                        <Text style={s.bold}>
                            {money(
                                payments
                                    .filter((p) => p.direction === direction)
                                    .reduce((sum, p) => sum + p.amount, 0),
                            )}
                        </Text>
                    </View>
                ))}
            </Card>
            <Heading title="Spending with your circles" />
            {categories.length ? (
                <Card>
                    {categories.map((g) => (
                        <View key={g.name} style={{ gap: 8 }}>
                            <View style={s.between}>
                                <Text style={s.bold}>{g.name}</Text>
                                <Text style={s.caption}>{money(g.amount)}</Text>
                            </View>
                            <View style={t.progress}>
                                <View
                                    style={[
                                        t.progressFill,
                                        {
                                            width: `${(g.amount / largest) * 100}%`,
                                        },
                                    ]}
                                />
                            </View>
                        </View>
                    ))}
                </Card>
            ) : (
                <Text style={s.body}>
                    Group bill totals will appear here after you add a split.
                </Text>
            )}
            <Heading title="Records in this period" />
            {state.debts.map((debt) => (
                <DebtRow
                    key={debt.id}
                    debt={debt}
                    onPress={() => open({ type: "debt", id: debt.id })}
                />
            ))}
            <Button
                title="Export report as CSV"
                icon="download"
                secondary
                disabled={!!rangeError}
                onPress={csv}
            />
        </>
    );
}

export function Settings({
    workspace,
    open,
    logout,
    push,
}: Props & { logout: () => void; push: DevicePush }) {
    const { session, user } = useAuth();
    const [busy, setBusy] = useState(false);
    const [photo, setPhoto] = useState(user?.public_avatar ?? null);
    const [readingPhoto, setReadingPhoto] = useState(false);
    useEffect(() => {
        setPhoto(
            workspace.state.profile.avatar === undefined
                ? (user?.public_avatar ?? null)
                : workspace.state.profile.avatar,
        );
    }, [user?.public_avatar, workspace.state.profile.avatar]);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [username, setUsername] = useState(user?.username ?? "");
    const [displayName, setDisplayName] = useState(
        user?.public_display_name ?? workspace.state.profile.displayName,
    );
    async function action(fn: () => Promise<unknown>, notice: string) {
        if (busy) return;
        setBusy(true);
        setError("");
        setMessage("");
        try {
            await fn();
            setMessage(notice);
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }
    const profile = workspace.state.profile;
    return (
        <>
            <ScreenTitle
                eyebrow="YOUR PERSONAL SPACE"
                title="Account settings"
                subtitle="Manage your profile, preferences, and security."
            />
            <Card>
                <View style={{ alignItems: "center", gap: 10 }}>
                    <Avatar
                        name={profile.displayName || profile.name}
                        accountId={user?.id}
                        src={profile.avatar ?? user?.public_avatar}
                        large
                    />
                    <Text style={[s.h2, { textAlign: "center" }]}>
                        {profile.displayName || profile.name}
                    </Text>
                    <Text style={s.body}>{user?.email}</Text>
                    <Badge
                        label={
                            user?.email_verified_at
                                ? "verified"
                                : "verification pending"
                        }
                    />
                </View>
                <Button
                    title="Edit profile & payment details"
                    icon="edit"
                    secondary
                    onPress={() => open({ type: "profile" })}
                />
            </Card>
            <Notice error>{error}</Notice>
            <Notice>{message}</Notice>
            <ChangePinSettings />
            <Disclosure
                title="Account identity"
                icon="user"
                subtitle="Your display name and photo appear in account search. Your username is private."
            >
                <PhotoEditor
                    value={photo}
                    onChange={setPhoto}
                    onBusyChange={setReadingPhoto}
                />
                <Field
                    label="Public display name"
                    value={displayName}
                    onChangeText={setDisplayName}
                    maxLength={80}
                />
                <Field
                    label="Private username"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    maxLength={30}
                />
                <Button
                    title="Save account identity"
                    busy={busy}
                    disabled={workspace.busy || readingPhoto}
                    onPress={() =>
                        void action(async () => {
                            await session.api.request("/account/profile", {
                                method: "PUT",
                                body: {
                                    username: username.trim().toLowerCase(),
                                    display_name: displayName.trim(),
                                    avatar: photo,
                                },
                            });
                            await session.refresh();
                            await workspace.refresh();
                        }, "Account identity saved.")
                    }
                />
            </Disclosure>
            <Disclosure
                title="Email verification"
                icon="mail"
                subtitle="Verify your email to link debts with other accounts."
            >
                <Button
                    title="Refresh verification status"
                    secondary
                    busy={busy}
                    onPress={() =>
                        void action(
                            () => session.refresh(),
                            "Verification status refreshed.",
                        )
                    }
                />
                {!user?.email_verified_at && (
                    <Button
                        title="Resend verification email"
                        secondary
                        busy={busy}
                        onPress={() =>
                            void action(
                                () => session.sendVerification(),
                                "Verification email requested. Check your inbox and spam folder.",
                            )
                        }
                    />
                )}
            </Disclosure>
            <Disclosure title="Reminders & notifications" icon="bell">
                <View style={s.between}>
                    <Text style={[s.body, s.flex]}>
                        Personal reminder prompts
                    </Text>
                    <Switch
                        accessibilityLabel="Personal reminder prompts"
                        trackColor={{ true: colors.teal }}
                        value={profile.preferences?.reminders !== false}
                        disabled={workspace.busy}
                        onValueChange={(value) => {
                            void workspace.save(
                                {
                                    ...workspace.state,
                                    profile: {
                                        ...profile,
                                        preferences: {
                                            ...profile.preferences,
                                            reminders: value,
                                        },
                                    },
                                },
                                "Preference saved",
                            );
                        }}
                    />
                </View>
            </Disclosure>
            <DeviceNotifications push={push} />
            <Disclosure title="Preferences & privacy" icon="settings">
                <View style={s.between}>
                    <Text style={[s.body, s.flex]}>
                        Weekly check-in preference
                    </Text>
                    <Switch
                        accessibilityLabel="Weekly check-in preference"
                        trackColor={{ true: colors.teal }}
                        value={Boolean(profile.preferences?.weeklyDigest)}
                        disabled={workspace.busy}
                        onValueChange={(value) =>
                            void workspace.save(
                                {
                                    ...workspace.state,
                                    profile: {
                                        ...profile,
                                        preferences: {
                                            ...profile.preferences,
                                            weeklyDigest: value,
                                        },
                                    },
                                },
                                "Preference saved",
                            )
                        }
                    />
                </View>
                <Text style={s.caption}>
                    Saved for future email digests. Email delivery is not
                    active.
                </Text>
                <Text style={s.body}>Philippine Peso (₱) · Asia/Manila</Text>
                <Text style={s.caption}>
                    Your financial information stays in your private workspace.
                </Text>
            </Disclosure>
            <Disclosure title="Account & security" icon="shield">
                <Button
                    title="Change password"
                    icon="lock"
                    secondary
                    busy={busy}
                    onPress={() =>
                        void action(
                            () => session.api.auth.forgotPassword(user!.email),
                            "Password recovery link requested. Check your inbox and spam folder.",
                        )
                    }
                />
                <Button
                    title="Download complete workspace"
                    icon="download"
                    secondary
                    busy={busy}
                    onPress={() =>
                        void action(
                            () =>
                                exportFile(
                                    `utangph-workspace-${today()}.json`,
                                    JSON.stringify(workspace.state, null, 2),
                                    "application/json",
                                ),
                            "Workspace export opened.",
                        )
                    }
                />
                <Text style={s.caption}>
                    Contact your application administrator for account email
                    changes or deletion requests.
                </Text>
            </Disclosure>
            <Card>
                <Text style={s.h2}>Your records, connected</Text>
                <Text style={s.body}>
                    Your workspace is shared with the web app. Pull down on any
                    screen to load the latest records.
                </Text>
                <Button
                    title="Refresh workspace"
                    secondary
                    disabled={workspace.loading}
                    onPress={() => void workspace.refresh()}
                />
            </Card>
            <Button
                title="Sign out"
                danger
                onPress={logout}
                disabled={busy || workspace.busy}
            />
        </>
    );
}

export const t = StyleSheet.create({
    balanceCard: {
        backgroundColor: colors.dark,
        padding: space.xxl,
        borderRadius: radius.xxl,
        gap: space.md,
        overflow: "hidden",
    },
    balanceLabel: {
        color: colors.onDark,
        fontSize: 11,
        letterSpacing: 1,
        fontWeight: "600",
    },
    balanceIcon: {
        height: 44,
        width: 44,
        borderRadius: radius.pill,
        backgroundColor: colors.darkSurface,
        alignItems: "center",
        justifyContent: "center",
    },
    balanceValue: {
        fontSize: 40,
        color: colors.white,
        letterSpacing: -1.4,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
    },
    balanceFoot: { color: colors.onDark, fontSize: 12, lineHeight: 19 },
    balanceLine: {
        height: 1,
        backgroundColor: colors.darkLine,
        marginVertical: space.sm,
    },
    balanceColumns: { flexDirection: "row", gap: 18 },
    balanceSmall: {
        color: colors.white,
        fontSize: 21,
        fontWeight: "600",
        marginTop: 9,
        marginBottom: 5,
        letterSpacing: -0.6,
        fontVariant: ["tabular-nums"],
    },
    balanceDivider: { width: 1, backgroundColor: colors.darkLine },
    quickActions: {
        flexDirection: "row",
        gap: space.sm,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.xl,
        padding: space.md,
    },
    quickAction: {
        flex: 1,
        alignItems: "center",
        padding: space.sm,
        paddingHorizontal: 5,
        backgroundColor: colors.white,
        borderRadius: radius.md,
        gap: space.sm,
    },
    quickIcon: {
        width: 46,
        height: 46,
        backgroundColor: colors.sage,
        borderRadius: radius.lg,
        alignItems: "center",
        justifyContent: "center",
    },
    quickLabel: {
        color: colors.ink,
        fontSize: 12,
        fontWeight: "600",
        textAlign: "center",
    },
    nudge: {
        flexDirection: "row",
        gap: 13,
        alignItems: "center",
        backgroundColor: colors.sand,
        padding: space.lg,
        borderRadius: radius.lg,
    },
    groupMark: {
        width: 48,
        height: 48,
        borderRadius: radius.lg,
        backgroundColor: colors.sage,
        alignItems: "center",
        justifyContent: "center",
    },
    progress: {
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.sage,
        overflow: "hidden",
    },
    progressFill: {
        height: "100%",
        backgroundColor: colors.teal,
        borderRadius: 4,
    },
    unreadDot: {
        height: 7,
        width: 7,
        backgroundColor: colors.teal,
        borderRadius: 4,
    },
    attachment: {
        height: 230,
        width: "100%",
        borderRadius: 14,
        backgroundColor: colors.sage,
    },
    footnote: { alignItems: "center", gap: 4, paddingTop: 12 },
});
