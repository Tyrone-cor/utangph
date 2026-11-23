import {
    updateAccountReminder,
    scheduleParts,
    scheduledInstant,
} from "../../shared/reminders";
import type { ReminderChange } from "../../shared/reminders";
import { deliverReminder } from "./reminderDelivery";
import { useRef, useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { useAuth } from "@untangph/auth/react";
import type { AppState, Debt, Group, Reminder } from "../../shared/finance";
import { debtOutstanding, money, today } from "../../shared/finance";
import type { Workspace } from "./useWorkspace";
import type { Open } from "./screens";
import { DebtRow } from "./RecordRow";
import {
    Button,
    Card,
    Check,
    Choice,
    Field,
    Heading,
    Notice,
    colors,
    s,
} from "./ui";
import { Icon } from "./Icons";
import { copyText } from "./media";
import { errorMessage } from "./errors";
import { emptyFilters, validFilterDate } from "./filters";
import type { LedgerFilters } from "./filters";
export { reportRange, recordsCsv } from "./filters";

export function Search({
    workspace,
    open,
    onGroup,
}: {
    workspace: Workspace;
    open: Open;
    onGroup: (id: string) => void;
}) {
    const [query, setQuery] = useState("");
    const term = query.trim().toLowerCase();
    const groups = workspace.state.groups.filter((g) =>
        `${g.name} ${g.description} ${g.members.join(" ")}`
            .toLowerCase()
            .includes(term),
    );
    const debts = workspace.state.debts.filter((d) =>
        `${d.person} ${d.description} ${d.notes ?? ""} ${d.payments.map((p) => `${p.method} ${p.reference ?? ""}`).join(" ")}`
            .toLowerCase()
            .includes(term),
    );
    const bills = workspace.state.bills.filter((b) =>
        `${b.title} ${b.notes ?? ""}`.toLowerCase().includes(term),
    );
    return (
        <>
            <Field
                label="Search people, expenses, payments, and groups"
                icon="search"
                value={query}
                onChangeText={setQuery}
                autoFocus
                autoCorrect={false}
            />
            {term ? (
                <>
                    {groups.map((g) => (
                        <Button
                            key={g.id}
                            title={`${g.name} · ${g.members.length} members`}
                            icon="groups"
                            secondary
                            onPress={() => onGroup(g.id)}
                        />
                    ))}
                    {debts.map((d) => (
                        <DebtRow
                            key={d.id}
                            debt={d}
                            onPress={() => open({ type: "debt", id: d.id })}
                        />
                    ))}
                    {bills.map((b) => (
                        <Button
                            key={b.id}
                            title={`${b.title} · ${money(b.result.total)}`}
                            icon="receipt"
                            secondary
                            onPress={() => open({ type: "bill", id: b.id })}
                        />
                    ))}
                    {!groups.length && !debts.length && !bills.length && (
                        <Notice>
                            No matching records. Try another search.
                        </Notice>
                    )}
                </>
            ) : (
                <Text style={s.body}>Your records, one quick search away.</Text>
            )}
        </>
    );
}

export function TrackerFilters({
    value,
    onChange,
}: {
    value: LedgerFilters;
    onChange: (next: LedgerFilters) => void;
}) {
    const [expanded, setExpanded] = useState(false);
    return (
        <>
            <Button
                title={
                    expanded ? "Hide filters & sorting" : "Filters & sorting"
                }
                icon="filter"
                secondary
                onPress={() => setExpanded(!expanded)}
            />
            {expanded && (
                <Card>
                    <Choice
                        label="Sort transactions"
                        value={value.sort}
                        onChange={(sort) => onChange({ ...value, sort })}
                        options={[
                            { value: "newest", label: "Newest first" },
                            { value: "oldest", label: "Oldest first" },
                            { value: "amount", label: "Highest balance" },
                            { value: "name", label: "Name A–Z" },
                        ]}
                    />
                    {(
                        [
                            ["from", "From"],
                            ["to", "Until"],
                            ["due", "Due by"],
                            ["min", "Minimum PHP"],
                            ["max", "Maximum PHP"],
                        ] as const
                    ).map(([key, label]) => (
                        <Field
                            key={key}
                            label={label}
                            value={value[key]}
                            onChangeText={(text) =>
                                onChange({ ...value, [key]: text })
                            }
                            placeholder={
                                key === "min" || key === "max"
                                    ? "0.00"
                                    : "YYYY-MM-DD"
                            }
                            keyboardType={
                                key === "min" || key === "max"
                                    ? "decimal-pad"
                                    : "default"
                            }
                        />
                    ))}
                    <Check
                        label="Include archives"
                        checked={value.archived}
                        onChange={(archived) =>
                            onChange({ ...value, archived })
                        }
                    />
                    <Button
                        title="Clear filters"
                        secondary
                        onPress={() => onChange({ ...emptyFilters })}
                    />
                </Card>
            )}
        </>
    );
}

export function GroupMembers({
    workspace,
    group,
    open,
}: {
    workspace: Workspace;
    group: Group;
    open: Open;
}) {
    const [member, setMember] = useState("");
    const [error, setError] = useState("");
    async function save(members: string[]) {
        return workspace.save(
            {
                ...workspace.state,
                groups: workspace.state.groups.map((g) =>
                    g.id === group.id ? { ...g, members } : g,
                ),
            },
            "Group members updated",
        );
    }
    return (
        <>
            <Heading title="Group members" />
            <Notice error>{error}</Notice>
            <Card>
                {group.members.map((name, i) => (
                    <View key={name} style={s.between}>
                        <Text style={[s.body, s.flex]}>
                            {name}
                            {i === 0 ? " · Organizer" : ""}
                        </Text>
                        {i > 0 && (
                            <Button
                                title={`Remove ${name}`}
                                icon="trash"
                                secondary
                                compact
                                disabled={workspace.busy}
                                onPress={() => {
                                    if (
                                        workspace.state.debts.some(
                                            (d) =>
                                                d.groupId === group.id &&
                                                d.person === name &&
                                                !d.archived &&
                                                debtOutstanding(d) > 0,
                                        )
                                    ) {
                                        setError(
                                            "Settle this member’s outstanding balance before removing them.",
                                        );
                                        return;
                                    }
                                    Alert.alert(
                                        `Remove ${name}?`,
                                        "This changes your private group membership.",
                                        [
                                            {
                                                text: "Keep member",
                                                style: "cancel",
                                            },
                                            {
                                                text: "Remove",
                                                style: "destructive",
                                                onPress: () =>
                                                    void save(
                                                        group.members.filter(
                                                            (m) => m !== name,
                                                        ),
                                                    ),
                                            },
                                        ],
                                    );
                                }}
                            />
                        )}
                    </View>
                ))}
                <Field
                    label="New member name"
                    value={member}
                    onChangeText={setMember}
                    maxLength={80}
                />
                <Button
                    title="Add member"
                    icon="plus"
                    secondary
                    disabled={workspace.busy || group.members.length >= 50}
                    onPress={() => {
                        const name = member.trim();
                        if (
                            !name ||
                            group.members.some(
                                (m) => m.toLowerCase() === name.toLowerCase(),
                            )
                        ) {
                            setError("Enter a unique member name.");
                            return;
                        }
                        setError("");
                        void save([...group.members, name]).then((ok) => {
                            if (ok) setMember("");
                        });
                    }}
                />
                <Text style={s.caption}>
                    Adding a name does not send an invitation or grant account
                    access.
                </Text>
            </Card>
            <Heading title="Your group settlement plan" />
            {workspace.state.debts
                .filter(
                    (d) =>
                        d.groupId === group.id &&
                        !d.archived &&
                        debtOutstanding(d) > 0,
                )
                .map((d) => (
                    <Card key={d.id}>
                        <Text style={s.bold}>
                            {d.direction === "lent"
                                ? `${d.person} → You`
                                : `You → ${d.person}`}{" "}
                            · {money(debtOutstanding(d))}
                        </Text>
                        <Button
                            title={`Record payment for ${d.person}`}
                            icon="wallet"
                            secondary
                            onPress={() => open({ type: "payment", id: d.id })}
                        />
                    </Card>
                ))}
        </>
    );
}

export function ReportFilters({
    state,
    period,
    setPeriod,
    group,
    setGroup,
    from,
    setFrom,
    to,
    setTo,
}: {
    state: AppState;
    period: string;
    setPeriod: (value: string) => void;
    group: string;
    setGroup: (value: string) => void;
    from: string;
    setFrom: (value: string) => void;
    to: string;
    setTo: (value: string) => void;
}) {
    return (
        <>
            <Choice
                label="Period"
                value={period}
                onChange={setPeriod}
                options={[
                    ["month", "This month"],
                    ["last-month", "Last month"],
                    ["quarter", "Last 3 months"],
                    ["year", "This year"],
                    ["custom", "Custom range"],
                    ["all", "All time"],
                ].map(([value, label]) => ({ value, label }))}
            />
            <Choice
                label="Group"
                value={group}
                onChange={setGroup}
                options={[
                    { value: "all", label: "All records" },
                    ...state.groups.map((g) => ({
                        value: g.id,
                        label: g.name,
                    })),
                ]}
            />
            {period === "custom" && (
                <>
                    <Field
                        label="Report from"
                        value={from}
                        onChangeText={setFrom}
                        placeholder="YYYY-MM-DD"
                    />
                    <Field
                        label="Report until"
                        value={to}
                        onChangeText={setTo}
                        placeholder="YYYY-MM-DD"
                    />
                </>
            )}
        </>
    );
}

export function MonthlyChart({ debts }: { debts: Debt[] }) {
    const now = today(),
        year = Number(now.slice(0, 4)),
        month = Number(now.slice(5, 7));
    const months = Array.from({ length: 6 }, (_, i) => {
        const date = new Date(Date.UTC(year, month - 6 + i, 1)),
            key = date.toISOString().slice(0, 7);
        return {
            label: date.toLocaleDateString("en-PH", {
                month: "short",
                timeZone: "UTC",
            }),
            lent: debts
                .filter((d) => d.direction === "lent" && d.date.startsWith(key))
                .reduce((sum, d) => sum + d.amount, 0),
            borrowed: debts
                .filter(
                    (d) => d.direction === "borrowed" && d.date.startsWith(key),
                )
                .reduce((sum, d) => sum + d.amount, 0),
        };
    });
    const peak = Math.max(1, ...months.flatMap((m) => [m.lent, m.borrowed]));
    return (
        <Card>
            <Heading
                title="Lending & borrowing"
                subtitle="Original amounts in the selected period, over the last six months."
            />
            <View style={s.wrap}>
                <View style={[s.row, { gap: 6 }]}>
                    <View
                        style={{
                            width: 8,
                            height: 8,
                            borderRadius: 3,
                            backgroundColor: colors.teal,
                        }}
                    />
                    <Text style={s.caption}>Lent</Text>
                </View>
                <View style={[s.row, { gap: 6 }]}>
                    <View
                        style={{
                            width: 8,
                            height: 8,
                            borderRadius: 3,
                            backgroundColor: colors.amber,
                        }}
                    />
                    <Text style={s.caption}>Borrowed</Text>
                </View>
            </View>
            <View
                style={[
                    s.row,
                    {
                        height: 165,
                        alignItems: "flex-end",
                        justifyContent: "space-around",
                    },
                ]}
            >
                {months.map((m) => (
                    <View
                        key={m.label}
                        accessible
                        accessibilityLabel={`${m.label}: ${money(m.lent)} lent and ${money(m.borrowed)} borrowed`}
                        style={{ flex: 1, gap: 8, alignItems: "center" }}
                    >
                        <View
                            style={{
                                height: 125,
                                flexDirection: "row",
                                alignItems: "flex-end",
                                gap: 3,
                            }}
                        >
                            <View
                                style={{
                                    width: 9,
                                    height: Math.max(1, (m.lent / peak) * 125),
                                    backgroundColor: colors.teal,
                                    borderRadius: 3,
                                }}
                            />
                            <View
                                style={{
                                    width: 9,
                                    height: Math.max(
                                        1,
                                        (m.borrowed / peak) * 125,
                                    ),
                                    backgroundColor: colors.amber,
                                    borderRadius: 3,
                                }}
                            />
                        </View>
                        <Text style={s.caption}>{m.label}</Text>
                    </View>
                ))}
            </View>
        </Card>
    );
}

export function ReminderActions({
    workspace,
    reminder,
    onDelivered,
}: {
    workspace: Workspace;
    reminder: Reminder;
    onDelivered?: () => void;
}) {
    const { session, user } = useAuth();
    const [editing, setEditing] = useState(false),
        [message, setMessage] = useState(reminder.message ?? ""),
        [date, setDate] = useState(reminder.date),
        [time, setTime] = useState(
            reminder.scheduledAt
                ? scheduleParts(
                      reminder.scheduledAt,
                      reminder.timezone ?? "Asia/Manila",
                  ).time
                : "09:00",
        ),
        [timezone, setTimezone] = useState(reminder.timezone ?? "Asia/Manila"),
        [busy, setBusy] = useState(false),
        [error, setError] = useState("");
    const active = useRef(false),
        receipt = useRef<Reminder | null>(null);
    async function send() {
        if (active.current || workspace.busy) return;
        active.current = true;
        setBusy(true);
        setError("");
        try {
            const sent =
                receipt.current ??
                (await deliverReminder(
                    workspace,
                    session.api,
                    user!.id,
                    reminder,
                ));
            receipt.current = sent;
            onDelivered?.();
            const saved = sent.serverId
                ? (await workspace.refresh(), true)
                : await workspace.save(
                      {
                          ...workspace.state,
                          reminders: workspace.state.reminders.map((r) =>
                              r.id === reminder.id ? sent : r,
                          ),
                      },
                      "Reminder sent",
                  );
            if (!saved)
                throw new Error(
                    "Your reminder was delivered. Retry to save its history safely.",
                );
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            active.current = false;
            setBusy(false);
        }
    }
    async function changeServer(change: ReminderChange) {
        if (active.current || workspace.busy) return;
        active.current = true;
        setBusy(true);
        setError("");
        try {
            await updateAccountReminder(session.api, reminder, change);
            await workspace.refresh();
            setEditing(false);
            workspace.setMessage(
                change.action === "cancel"
                    ? "Reminder cancelled"
                    : "Reminder updated",
            );
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            active.current = false;
            setBusy(false);
        }
    }
    return (
        <>
            <Button
                title="Copy reminder"
                icon="copy"
                secondary
                compact
                onPress={() =>
                    void copyText(reminder.message ?? "")
                        .then(() => workspace.setMessage("Reminder copied"))
                        .catch((e) => setError(errorMessage(e)))
                }
            />
            <Button
                title="Share reminder"
                icon="send"
                secondary
                compact
                onPress={() =>
                    void Share.share({
                        message: reminder.message ?? reminder.title,
                    }).catch((e) => setError(errorMessage(e)))
                }
            />
            {reminder.status === "scheduled" && (
                <>
                    {reminder.account && (
                        <Button
                            title={
                                receipt.current
                                    ? "Save delivery history"
                                    : "Send to account"
                            }
                            icon="send"
                            secondary
                            busy={busy}
                            disabled={
                                workspace.busy || !user?.email_verified_at
                            }
                            onPress={() => void send()}
                        />
                    )}
                    {reminder.serverId && (
                        <Button
                            title="Cancel reminder"
                            danger
                            compact
                            disabled={workspace.busy || busy}
                            onPress={() =>
                                void changeServer({ action: "cancel" })
                            }
                        />
                    )}
                    <Button
                        title={editing ? "Close editor" : "Edit reminder"}
                        icon="edit"
                        secondary
                        compact
                        disabled={busy || !!receipt.current}
                        onPress={() => setEditing(!editing)}
                    />
                    {editing && (
                        <Card>
                            <Field
                                label="Reminder message"
                                value={message}
                                onChangeText={setMessage}
                                multiline
                                maxLength={2000}
                            />
                            <Field
                                label="Remind me on"
                                value={date}
                                onChangeText={setDate}
                                placeholder="YYYY-MM-DD"
                            />
                            {reminder.serverId && (
                                <>
                                    <Field
                                        label="Reminder time (24-hour)"
                                        value={time}
                                        onChangeText={setTime}
                                        placeholder="HH:mm"
                                    />
                                    <Field
                                        label="Time zone"
                                        value={timezone}
                                        onChangeText={setTimezone}
                                        autoCapitalize="none"
                                    />
                                </>
                            )}
                            <Button
                                title="Save reminder changes"
                                disabled={workspace.busy || busy}
                                onPress={() => {
                                    if (reminder.serverId) {
                                        try {
                                            if (!message.trim())
                                                throw new Error(
                                                    "Write a reminder message.",
                                                );
                                            void changeServer({
                                                action: "update",
                                                message: message.trim(),
                                                timezone,
                                                scheduled_at: scheduledInstant(
                                                    date,
                                                    time,
                                                    timezone,
                                                ),
                                            });
                                        } catch (e) {
                                            setError(errorMessage(e));
                                        }
                                        return;
                                    }
                                    if (
                                        !message.trim() ||
                                        !validFilterDate(date) ||
                                        date < today()
                                    ) {
                                        setError(
                                            "Add a message and choose today or a future date.",
                                        );
                                        return;
                                    }
                                    void workspace
                                        .save(
                                            {
                                                ...workspace.state,
                                                reminders:
                                                    workspace.state.reminders.map(
                                                        (r) =>
                                                            r.id === reminder.id
                                                                ? {
                                                                      ...r,
                                                                      message:
                                                                          message.trim(),
                                                                      date,
                                                                      account:
                                                                          r.account
                                                                              ? {
                                                                                    ...r.account,
                                                                                    requestId:
                                                                                        Crypto.randomUUID(),
                                                                                }
                                                                              : undefined,
                                                                  }
                                                                : r,
                                                    ),
                                            },
                                            "Reminder updated",
                                        )
                                        .then((ok) => {
                                            if (ok) setEditing(false);
                                        });
                                }}
                            />
                        </Card>
                    )}
                </>
            )}
            <Notice error>{error}</Notice>
        </>
    );
}

export function Plus() {
    return (
        <>
            <Icon name="crown" size={38} />
            <Text style={s.eyebrow}>A LITTLE MORE, WHEN YOU NEED IT</Text>
            <Text style={s.h1}>More clarity. More peace of mind.</Text>
            <Text style={s.body}>
                Meet UtangPH Plus. Thoughtful extras to make sharing life a
                little simpler.
            </Text>
            <Notice>IN THE WORKS · COMING SOON</Notice>
            {[
                [
                    "receipt",
                    "Let receipts do the talking",
                    "Receipt scanning assistance for quicker bill splitting.",
                ],
                [
                    "chart",
                    "See a little further",
                    "Deeper insights and more detailed reports.",
                ],
                [
                    "download",
                    "Keep the bigger picture",
                    "Enhanced exports and flexible report formats.",
                ],
                [
                    "bell",
                    "A reminder in your own words",
                    "Custom templates for your everyday.",
                ],
            ].map(([icon, title, description]) => (
                <Card key={title}>
                    <Icon name={icon} />
                    <Text style={s.h2}>{title}</Text>
                    <Text style={s.body}>{description}</Text>
                </Card>
            ))}
            <Text style={s.body}>
                The essentials stay free. Track utang, split bills, manage
                groups, and record payments without a subscription.
            </Text>
            <Text style={s.caption}>
                No subscriptions or payments are being collected.
            </Text>
        </>
    );
}
