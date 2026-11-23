import {
    createAccountReminder,
    scheduleParts,
    scheduledInstant,
} from "../../shared/reminders";
import { useEffect, useRef, useState } from "react";
import { Share, Text, View } from "react-native";
import { ApiError } from "@untangph/api-client";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import * as Crypto from "expo-crypto";
import type { Account } from "../../shared/sharing";
import type {
    Debt,
    Attachment,
    Group,
    PaymentAccount,
    SplitMode,
} from "../../shared/finance";
import {
    addBill,
    addContributionGoal,
    addDebt,
    addGroup,
    addReminder,
    calculateSplit,
    debtOutstanding,
    money,
    parseMoney,
    recordContribution,
    recordPayment,
    submittedTotal,
    today,
    uid,
    updateDebt,
} from "../../shared/finance";
import type { Workspace } from "./useWorkspace";
import { Avatar } from "./Avatar";
import { AttachmentInput, PhotoEditor, copyText } from "./media";
import {
    Badge,
    Button,
    Card,
    Check,
    Choice,
    Field,
    Notice,
    Touch as Pressable,
    s,
} from "./ui";
import { colors } from "./theme";

type Props = {
    workspace: Workspace;
    onDone: () => void;
    onBusyChange?: (busy: boolean) => void;
};
const names = (value: string) =>
    value
        .split(/[,\n]/)
        .map((p) => p.trim())
        .filter(Boolean);
const required = (value: string, label: string) => {
    if (!value.trim()) throw new Error(`${label} is required.`);
    return value.trim();
};
function ensureEditableSource(workspace: Workspace, debt?: Debt) {
    if (
        debt &&
        !debt.shared &&
        workspace.debts.some(
            (record) =>
                record.source_record_id === debt.id &&
                (record.status === "pending" || record.source_linked_at),
        )
    ) {
        throw new Error(
            "This record is reserved by an account proposal. Open that proposal and resolve it before changing the original record.",
        );
    }
}

function useSubmit({ workspace, onDone, onBusyChange }: Props) {
    const { session } = useAuth();
    const [error, setError] = useState("");
    const active = useRef(false);
    async function run(action: () => Promise<boolean>) {
        if (active.current || workspace.busy) return;
        active.current = true;
        onBusyChange?.(true);
        setError("");
        workspace.setError("");
        try {
            if (await action()) onDone();
        } catch (failure) {
            if (failure instanceof ApiError && failure.status === 401)
                await session.clear(
                    "Your session has expired. Please sign in again.",
                );
            else setError(describeError(failure));
        } finally {
            active.current = false;
            onBusyChange?.(false);
        }
    }
    return { error, run };
}
function Footer({
    workspace,
    error,
    title,
    onPress,
    disabled,
}: {
    workspace: Workspace;
    error: string;
    title: string;
    onPress: () => void;
    disabled?: boolean;
}) {
    return (
        <View
            style={[
                s.stack,
                {
                    paddingTop: 12,
                    borderTopWidth: 1,
                    borderTopColor: colors.line,
                },
            ]}
        >
            <Notice error>{error || workspace.error}</Notice>
            <Button
                title={title}
                onPress={onPress}
                busy={workspace.busy}
                disabled={disabled || workspace.conflict}
            />
        </View>
    );
}

export function InviteForm(props: Props & { debt: Debt }) {
    const { workspace, debt } = props;
    const { session, user } = useAuth();
    const form = useSubmit(props);
    const [email, setEmail] = useState("");
    const [agree, setAgree] = useState(false);
    const [url, setUrl] = useState("");
    const [notice, setNotice] = useState("");
    const retry = useRef<{ signature: string; key: string } | null>(null);
    async function manage(action: "create" | "revoke") {
        await form.run(async () => {
            ensureEditableSource(workspace, debt);
            const address = email.trim().toLowerCase();
            if (
                action === "create" &&
                (!agree || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
            )
                throw new Error(
                    "Enter the recipient’s email and confirm the intended person.",
                );
            const input = {
                source_record_id: debt.id,
                action,
                ...(action === "create" ? { email: address } : {}),
            };
            const signature = JSON.stringify(input);
            if (retry.current?.signature !== signature)
                retry.current = { signature, key: Crypto.randomUUID() };
            const { body } = await session.api.request<{
                data: { url: string | null };
            }>("/debt-invitations", {
                method: "POST",
                body: input,
                idempotencyKey: retry.current.key,
            });
            if (!body?.data || (action === "create" && !body.data.url))
                throw new Error(
                    "The invitation response is incomplete. Retry safely.",
                );
            setUrl(body.data.url ?? "");
            retry.current = null;
            setNotice(
                action === "create"
                    ? "Your 7-day invitation is ready. Share it privately with this recipient."
                    : "The active invitation was revoked.",
            );
            return false;
        });
    }
    return (
        <>
            <Card>
                <Text style={s.h2}>{debt.person}</Text>
                <Text style={s.body}>
                    {debt.description} · {money(debtOutstanding(debt))}{" "}
                    remaining
                </Text>
            </Card>
            <Notice>
                The recipient must register, verify this exact email, and accept
                the terms. This record is reserved until the invitation expires
                or is revoked.
            </Notice>
            {!user?.email_verified_at && (
                <Notice error>
                    Verify your email in Account before creating an invitation.
                </Notice>
            )}
            {!url && (
                <>
                    <Field
                        label="Recipient email"
                        value={email}
                        onChangeText={(value) => {
                            setEmail(value);
                            setAgree(false);
                        }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={255}
                    />
                    <Check
                        label="I confirm this is the intended recipient’s email."
                        checked={agree}
                        onChange={setAgree}
                    />
                    <Footer
                        workspace={workspace}
                        error={form.error}
                        title="Create 7-day invitation"
                        disabled={!agree || !user?.email_verified_at}
                        onPress={() => void manage("create")}
                    />
                </>
            )}
            <Notice>{notice}</Notice>
            {url && (
                <>
                    <Field
                        label="Private invitation link"
                        value={url}
                        editable={false}
                        selectTextOnFocus
                    />
                    <Button
                        title="Share invitation privately"
                        onPress={() => {
                            void Share.share({
                                title: "UntangPH debt invitation",
                                message: url,
                            }).catch((failure) =>
                                workspace.setError(describeError(failure)),
                            );
                        }}
                    />
                    <Notice error>{form.error || workspace.error}</Notice>
                </>
            )}
            <Button
                title="Revoke active invitation"
                danger
                disabled={workspace.busy}
                onPress={() => void manage("revoke")}
            />
        </>
    );
}

export function ProfileForm(props: Props) {
    const { workspace } = props;
    const { user } = useAuth();
    const form = useSubmit(props);
    const profile = workspace.state.profile;
    const [name, setName] = useState(profile.name);
    const [displayName, setDisplayName] = useState(profile.displayName);
    const [mobile, setMobile] = useState(profile.mobile ?? "");
    const [avatar, setAvatar] = useState(
        profile.avatar === undefined
            ? (user?.public_avatar ?? null)
            : profile.avatar,
    );
    const [reading, setReading] = useState(false);
    const [methods, setMethods] = useState<PaymentAccount[]>(
        profile.paymentMethods ?? [],
    );
    function update(index: number, changes: Partial<PaymentAccount>) {
        setMethods(
            methods.map((m, i) => (i === index ? { ...m, ...changes } : m)),
        );
    }
    return (
        <>
            <PhotoEditor
                value={avatar}
                onChange={setAvatar}
                onBusyChange={(busy) => {
                    setReading(busy);
                    props.onBusyChange?.(busy);
                }}
            />
            <Field
                label="Full name"
                value={name}
                onChangeText={setName}
                maxLength={255}
            />
            <Field
                label="Workspace display name"
                value={displayName}
                onChangeText={setDisplayName}
                maxLength={80}
            />
            <Field
                label="Mobile (optional)"
                value={mobile}
                onChangeText={setMobile}
                keyboardType="phone-pad"
                maxLength={30}
            />
            <Text style={s.h2}>Payment details</Text>
            {methods.map((method, index) => (
                <Card key={index}>
                    <Choice
                        label={`Payment account ${index + 1}`}
                        value={method.type}
                        onChange={(type) => update(index, { type })}
                        options={[
                            "GCash",
                            "Maya",
                            "Bank Transfer",
                            "Cash",
                            "Other",
                        ].map((v) => ({ value: v, label: v }))}
                    />
                    <Field
                        label={`Account ${index + 1} name`}
                        value={method.name ?? ""}
                        onChangeText={(v) => update(index, { name: v })}
                        maxLength={100}
                    />
                    <Field
                        label={`Account ${index + 1} number`}
                        value={method.account ?? ""}
                        onChangeText={(v) => update(index, { account: v })}
                        maxLength={100}
                    />
                    <Button
                        title="Remove payment details"
                        danger
                        compact
                        onPress={() =>
                            setMethods(methods.filter((_, i) => i !== index))
                        }
                    />
                </Card>
            ))}
            <Button
                title="+ Add payment details"
                secondary
                onPress={() =>
                    setMethods([
                        ...methods,
                        { type: "GCash", name, account: "" },
                    ])
                }
                disabled={methods.length >= 10}
            />
            <Text style={s.caption}>
                Payment details are private. UntangPH does not hold money or
                process transfers.
            </Text>
            <Footer
                workspace={workspace}
                error={form.error}
                title="Save profile"
                disabled={reading}
                onPress={() =>
                    void form.run(async () =>
                        workspace.save(
                            {
                                ...workspace.state,
                                profile: {
                                    ...workspace.state.profile,
                                    name: required(name, "Name"),
                                    displayName: required(
                                        displayName,
                                        "Display name",
                                    ),
                                    mobile: mobile.trim(),
                                    avatar,
                                    paymentMethods: methods,
                                },
                            },
                            "Profile saved",
                        ),
                    )
                }
            />
        </>
    );
}

export function AccountPicker({
    value,
    onChange,
}: {
    value: Account | null;
    onChange: (account: Account | null) => void;
}) {
    const { session } = useAuth();
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<Account[]>([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    useEffect(() => {
        setResults([]);
        setError("");
        setSearched(false);
        setLoading(false);
        if (query.trim().length < 3 || value) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            setLoading(true);
            void session.api
                .request<Account[]>(
                    `/users/search?q=${encodeURIComponent(query.trim())}`,
                    { signal: controller.signal },
                )
                .then(({ body }) => {
                    if (!controller.signal.aborted) {
                        setResults(body ?? []);
                        setSearched(true);
                    }
                })
                .catch((failure) => {
                    if (!controller.signal.aborted)
                        setError(describeError(failure));
                })
                .finally(() => {
                    if (!controller.signal.aborted) setLoading(false);
                });
        }, 350);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [query, session, value]);
    if (value)
        return (
            <Card>
                <View style={s.row}>
                    <Avatar
                        name={value.display_name}
                        src={value.avatar}
                        accountId={value.id}
                    />
                    <Text style={[s.bold, s.flex]}>{value.display_name}</Text>
                    <Badge label="verified" />
                </View>
                <Button
                    title="Choose another account"
                    secondary
                    compact
                    onPress={() => {
                        onChange(null);
                        setQuery("");
                    }}
                />
            </Card>
        );
    return (
        <View style={s.stack}>
            <Field
                label="Find a registered account"
                value={query}
                onChangeText={setQuery}
                placeholder="Display name or exact email"
                autoCapitalize="none"
                hint="Enter at least 3 characters. Both accounts need a verified email to share a debt."
            />
            <Notice error>{error}</Notice>
            {loading && <Text style={s.caption}>Searching accounts…</Text>}
            {searched && !results.length && (
                <Text style={s.body}>
                    No matching accounts. Try their exact email address.
                </Text>
            )}
            {results.map((account) => (
                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                        disabled: account.email_verified !== true,
                    }}
                    disabled={account.email_verified !== true}
                    key={account.id}
                    onPress={() => onChange(account)}
                    style={[s.card, account.email_verified !== true && s.dim]}
                >
                    <View style={s.row}>
                        <Avatar
                            name={account.display_name}
                            src={account.avatar}
                            accountId={account.id}
                        />
                        <View style={s.flex}>
                            <Text style={s.bold}>{account.display_name}</Text>
                            <Text style={s.caption}>
                                {account.email_verified
                                    ? "Verified account · tap to select"
                                    : "Email verification pending"}
                            </Text>
                        </View>
                    </View>
                </Pressable>
            ))}
        </View>
    );
}

export function DebtForm(props: Props & { debt?: Debt; link?: boolean }) {
    const { workspace, debt, link } = props;
    const { user } = useAuth();
    const { state } = workspace;
    const form = useSubmit(props);
    const [attachment, setAttachment] = useState<Attachment | undefined>(
        debt?.attachment,
    );
    const [reading, setReading] = useState(false);
    const [kind, setKind] = useState<"private" | "shared">(
        link ? "shared" : "private",
    );
    const [person, setPerson] = useState(debt?.person ?? "");
    const [account, setAccount] = useState<Account | null>(null);
    const [description, setDescription] = useState(debt?.description ?? "");
    const [amount, setAmount] = useState(
        debt
            ? ((link ? debtOutstanding(debt) : debt.amount) / 100).toFixed(2)
            : "",
    );
    const [direction, setDirection] = useState<"lent" | "borrowed">(
        debt?.direction ?? "lent",
    );
    const [date, setDate] = useState(debt?.date ?? today());
    const [dueDate, setDueDate] = useState(debt?.dueDate ?? "");
    const [groupId, setGroupId] = useState(debt?.groupId ?? "");
    const [notes, setNotes] = useState(debt?.notes ?? "");
    const [agree, setAgree] = useState(false);
    const shared = kind === "shared";
    async function submit() {
        await form.run(async () => {
            ensureEditableSource(workspace, debt);
            const input = {
                person: shared ? (account?.display_name ?? "") : person,
                description: required(description, "Description"),
                amount: parseMoney(amount),
                direction,
                date,
                dueDate: dueDate.trim() || undefined,
                groupId: groupId || undefined,
                notes: notes.trim() || undefined,
                attachment,
            };
            // Apply the common validation to both types before sending a shared proposal.
            if (!debt || link) addDebt(state, input);
            if (shared) {
                if (!account || !agree || !user?.email_verified_at)
                    throw new Error(
                        "Select a verified account and confirm the intended person before sharing.",
                    );
                if (date > today())
                    throw new Error(
                        "The transaction date cannot be in the future.",
                    );
                if (description.trim().length > 500)
                    throw new Error(
                        "Shared descriptions may contain up to 500 characters.",
                    );
                return !!(await workspace.mutate(
                    "/debts",
                    {
                        counterparty_id: account.id,
                        description: input.description,
                        amount: input.amount,
                        direction,
                        date,
                        due_date: input.dueDate ?? null,
                        ...(link && debt ? { source_record_id: debt.id } : {}),
                    },
                    "Proposal sent. It becomes a shared balance when accepted.",
                    true,
                ));
            }
            return workspace.save(
                debt
                    ? updateDebt(state, debt.id, input)
                    : addDebt(state, input),
                debt ? "Record updated" : "Utang added to your tracker",
            );
        });
    }
    return (
        <>
            {!debt && workspace.sharingAvailable && (
                <Choice
                    label="Record type"
                    value={kind}
                    onChange={setKind}
                    options={[
                        { value: "private", label: "Personal record" },
                        { value: "shared", label: "Shared with an account" },
                    ]}
                />
            )}
            {shared ? (
                <>
                    <Notice>
                        {link
                            ? "Your original history is preserved. Only the remaining balance will be proposed to the other account."
                            : "The other person reviews and accepts the proposal before it affects either balance."}
                    </Notice>
                    {!user?.email_verified_at && (
                        <Notice error>
                            Verify your email in Account before sharing debts.
                        </Notice>
                    )}
                    <AccountPicker
                        value={account}
                        onChange={(value) => {
                            setAccount(value);
                            setAgree(false);
                        }}
                    />
                </>
            ) : (
                <Field
                    label="Person"
                    value={person}
                    onChangeText={setPerson}
                    placeholder="Who is this with?"
                    editable={!debt?.billId}
                    maxLength={160}
                />
            )}
            <Choice
                label="Direction"
                segmented
                value={direction}
                onChange={setDirection}
                options={[
                    { value: "lent", label: "They owe me" },
                    { value: "borrowed", label: "I owe them" },
                ]}
            />
            <Field
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="Dinner, groceries, a little help…"
                maxLength={500}
            />
            <Field
                label="Amount (PHP)"
                prominent
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                editable={!link && !debt?.billId}
            />
            <Field
                label="Transaction date"
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                autoCapitalize="none"
            />
            <Field
                label="Due date (optional)"
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
                autoCapitalize="none"
            />
            {!shared && (
                <>
                    <Choice
                        label="Group"
                        value={groupId}
                        onChange={setGroupId}
                        options={[
                            { value: "", label: "No group" },
                            ...state.groups.map((g) => ({
                                value: g.id,
                                label: g.name,
                            })),
                        ]}
                    />
                    <Field
                        label="Notes (optional)"
                        multiline
                        value={notes}
                        onChangeText={setNotes}
                        maxLength={2000}
                    />
                </>
            )}
            {shared && account && (
                <Check
                    label={`I recognize ${account.display_name} and confirm these are the terms I want to propose.`}
                    checked={agree}
                    onChange={setAgree}
                />
            )}
            {!shared && (
                <AttachmentInput
                    value={attachment}
                    onChange={setAttachment}
                    onBusyChange={(busy) => {
                        setReading(busy);
                        props.onBusyChange?.(busy);
                    }}
                />
            )}
            <Footer
                workspace={workspace}
                error={form.error}
                title={
                    shared
                        ? "Send debt proposal"
                        : debt
                          ? "Save changes"
                          : "Add utang"
                }
                onPress={() => void submit()}
                disabled={
                    reading ||
                    (shared && (!account || !agree || !user?.email_verified_at))
                }
            />
        </>
    );
}

export function PaymentForm(props: Props & { debt: Debt }) {
    const { workspace, debt } = props;
    const form = useSubmit(props);
    const [attachment, setAttachment] = useState<Attachment | undefined>(
        undefined,
    );
    const [reading, setReading] = useState(false);
    const [amount, setAmount] = useState(
        ((debtOutstanding(debt) - submittedTotal(debt)) / 100).toFixed(2),
    );
    const [method, setMethod] = useState("GCash");
    const [date, setDate] = useState(today());
    const [reference, setReference] = useState("");
    const [pending, setPending] = useState(false);
    return (
        <>
            <Card>
                <Text style={s.bold}>
                    {debt.person} · {debt.description}
                </Text>
                <Text style={s.body}>
                    Outstanding {money(debtOutstanding(debt))}
                    {submittedTotal(debt) > 0
                        ? ` · ${money(submittedTotal(debt))} awaiting review`
                        : ""}
                </Text>
            </Card>
            <Field
                label="Payment amount (PHP)"
                prominent
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
            />
            <Choice
                label="Payment method"
                value={method}
                onChange={setMethod}
                options={[
                    "GCash",
                    "Maya",
                    "Bank Transfer",
                    "Cash",
                    "Other",
                ].map((v) => ({ value: v, label: v }))}
            />
            <Field
                label="Payment date"
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
            />
            <Field
                label="Reference (optional)"
                value={reference}
                onChangeText={setReference}
                maxLength={100}
                autoCapitalize="none"
            />
            <Notice>
                {debt.shared && debt.direction === "borrowed"
                    ? "The creditor will review your payment. Your balance changes once they confirm receipt."
                    : "Confirm that this payment has been received before recording it."}
            </Notice>
            <AttachmentInput
                value={attachment}
                onChange={setAttachment}
                onBusyChange={(busy) => {
                    setReading(busy);
                    props.onBusyChange?.(busy);
                }}
            />
            {!debt.shared && (
                <Check
                    label="Save as pending for my review"
                    checked={pending}
                    onChange={setPending}
                />
            )}
            <Footer
                workspace={workspace}
                error={form.error}
                disabled={reading}
                title={
                    debt.shared && debt.direction === "borrowed"
                        ? "Submit payment for review"
                        : "Record payment"
                }
                onPress={() =>
                    void form.run(async () => {
                        ensureEditableSource(workspace, debt);
                        const input = {
                            amount: parseMoney(amount),
                            method,
                            date,
                            reference: reference.trim() || undefined,
                            attachment,
                        };
                        if (
                            input.amount <= 0 ||
                            input.amount >
                                debtOutstanding(debt) - submittedTotal(debt)
                        )
                            throw new Error(
                                "Enter a positive amount within the balance remaining after pending payments.",
                            );
                        if (debt.shared)
                            return !!(await workspace.mutate(
                                `/debts/${debt.shared.id}/payments`,
                                input,
                                "Payment recorded",
                                true,
                            ));
                        return workspace.save(
                            recordPayment(
                                workspace.state,
                                debt.id,
                                input,
                                pending ? "submit" : "self",
                            ),
                            "Payment recorded",
                        );
                    })
                }
            />
        </>
    );
}

export function SplitForm(props: Props & { groupId?: string }) {
    const { workspace } = props;
    const form = useSubmit(props);
    const [attachment, setAttachment] = useState<Attachment | undefined>(
        undefined,
    );
    const [reading, setReading] = useState(false);
    const [notes, setNotes] = useState("");
    const [title, setTitle] = useState("");
    const [amount, setAmount] = useState("");
    const [people, setPeople] = useState(
        props.groupId
            ? (workspace.state.groups
                  .find((g) => g.id === props.groupId)
                  ?.members.filter((p) => p.toLowerCase() !== "you")
                  .join(", ") ?? "")
            : "",
    );
    const [mode, setMode] = useState<SplitMode>("equal");
    const [groupId, setGroupId] = useState(props.groupId ?? "");
    const [date, setDate] = useState(today());
    const [fee, setFee] = useState("");
    const [discount, setDiscount] = useState("");
    const [shares, setShares] = useState<Record<string, string>>({});
    const [payers, setPayers] = useState<Record<string, string>>({});
    const [multiplePayers, setMultiplePayers] = useState(false);
    const [payer, setPayer] = useState("You");
    const [items, setItems] = useState<
        { id: string; name: string; amount: string; participants: string[] }[]
    >([{ id: Crypto.randomUUID(), name: "", amount: "", participants: [] }]);
    const participants = [
        "You",
        ...names(people).filter((p) => p.toLowerCase() !== "you"),
    ];
    function input() {
        const itemized =
            mode === "itemized"
                ? items.map((item) => ({
                      ...item,
                      amount: parseMoney(item.amount),
                  }))
                : [];
        const base =
            mode === "itemized"
                ? itemized.reduce((sum, item) => sum + item.amount, 0)
                : parseMoney(amount);
        const total =
            base +
            (fee ? parseMoney(fee) : 0) -
            (discount ? parseMoney(discount) : 0);
        if (!participants.includes(payer) && !multiplePayers)
            throw new Error("Choose a payer from the participants.");
        return {
            title,
            notes: notes.trim() || undefined,
            attachment,
            amount: base,
            participants,
            mode,
            date,
            groupId: groupId || undefined,
            fee: fee ? parseMoney(fee) : 0,
            discount: discount ? parseMoney(discount) : 0,
            customAmounts:
                mode === "custom"
                    ? Object.fromEntries(
                          participants.map((p) => [
                              p,
                              parseMoney(shares[p] || "0"),
                          ]),
                      )
                    : undefined,
            percentages:
                mode === "percentage"
                    ? Object.fromEntries(
                          participants.map((p) => [p, Number(shares[p] || 0)]),
                      )
                    : undefined,
            items: mode === "itemized" ? itemized : undefined,
            payers: multiplePayers
                ? participants
                      .filter((p) => payers[p])
                      .map((p) => ({
                          person: p,
                          amount: parseMoney(payers[p]),
                      }))
                : [{ person: payer, amount: total }],
        };
    }
    // Preview errors stay quiet while fields are incomplete; submission shows validation in full.
    let preview: ReturnType<typeof calculateSplit> | undefined;
    try {
        preview = calculateSplit(input());
    } catch {
        /* Incomplete draft. */
    }
    return (
        <>
            <Field
                label="Bill title"
                value={title}
                onChangeText={setTitle}
                placeholder="A good meal with good people"
                maxLength={200}
            />
            <Field
                label="Other participants"
                value={people}
                onChangeText={setPeople}
                placeholder="Ana, Miguel, Bea"
                hint="Separate names with commas. You are included automatically."
            />
            <Choice
                label="Group"
                value={groupId}
                onChange={(id) => {
                    setGroupId(id);
                    if (id)
                        setPeople(
                            workspace.state.groups
                                .find((g) => g.id === id)
                                ?.members.filter(
                                    (p) => p.toLowerCase() !== "you",
                                )
                                .join(", ") ?? "",
                        );
                }}
                options={[
                    { value: "", label: "No group" },
                    ...workspace.state.groups.map((g) => ({
                        value: g.id,
                        label: g.name,
                    })),
                ]}
            />
            <Choice
                label="How to split"
                value={mode}
                onChange={(v) => {
                    setMode(v);
                    setShares({});
                }}
                options={[
                    { value: "equal", label: "Equally" },
                    { value: "custom", label: "By amount" },
                    { value: "percentage", label: "By percentage" },
                    { value: "itemized", label: "By item" },
                ]}
            />
            {mode !== "itemized" && (
                <Field
                    label="Bill amount (PHP)"
                    prominent
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                />
            )}
            {(mode === "custom" || mode === "percentage") &&
                participants.map((p) => (
                    <Field
                        key={p}
                        label={`${p} (${mode === "custom" ? "PHP" : "%"})`}
                        value={shares[p] ?? ""}
                        onChangeText={(v) => setShares({ ...shares, [p]: v })}
                        keyboardType="decimal-pad"
                    />
                ))}
            {mode === "itemized" && (
                <>
                    {items.map((item, index) => (
                        <Card key={item.id}>
                            <Text style={s.bold}>Item {index + 1}</Text>
                            <Field
                                label={`Item ${index + 1} name`}
                                value={item.name}
                                onChangeText={(v) =>
                                    setItems(
                                        items.map((i) =>
                                            i.id === item.id
                                                ? { ...i, name: v }
                                                : i,
                                        ),
                                    )
                                }
                            />
                            <Field
                                label={`Item ${index + 1} amount (PHP)`}
                                value={item.amount}
                                onChangeText={(v) =>
                                    setItems(
                                        items.map((i) =>
                                            i.id === item.id
                                                ? { ...i, amount: v }
                                                : i,
                                        ),
                                    )
                                }
                                keyboardType="decimal-pad"
                            />
                            {participants.map((p) => (
                                <Check
                                    key={p}
                                    label={p}
                                    checked={item.participants.includes(p)}
                                    onChange={(checked) =>
                                        setItems(
                                            items.map((i) =>
                                                i.id === item.id
                                                    ? {
                                                          ...i,
                                                          participants: checked
                                                              ? [
                                                                    ...i.participants,
                                                                    p,
                                                                ]
                                                              : i.participants.filter(
                                                                    (v) =>
                                                                        v !== p,
                                                                ),
                                                      }
                                                    : i,
                                            ),
                                        )
                                    }
                                />
                            ))}
                            {items.length > 1 && (
                                <Button
                                    title="Remove item"
                                    secondary
                                    compact
                                    onPress={() =>
                                        setItems(
                                            items.filter(
                                                (i) => i.id !== item.id,
                                            ),
                                        )
                                    }
                                />
                            )}
                        </Card>
                    ))}
                    <Button
                        title="+ Add item"
                        secondary
                        onPress={() =>
                            setItems([
                                ...items,
                                {
                                    id: Crypto.randomUUID(),
                                    name: "",
                                    amount: "",
                                    participants: [],
                                },
                            ])
                        }
                    />
                </>
            )}
            <Field
                label="Service charge / fees (PHP, optional)"
                value={fee}
                onChangeText={setFee}
                keyboardType="decimal-pad"
            />
            <Field
                label="Discount (PHP, optional)"
                value={discount}
                onChangeText={setDiscount}
                keyboardType="decimal-pad"
            />
            <Check
                label="More than one person paid"
                checked={multiplePayers}
                onChange={setMultiplePayers}
            />
            {multiplePayers ? (
                participants.map((p) => (
                    <Field
                        key={p}
                        label={`${p} paid (PHP)`}
                        value={payers[p] ?? ""}
                        onChangeText={(v) => setPayers({ ...payers, [p]: v })}
                        keyboardType="decimal-pad"
                    />
                ))
            ) : (
                <Choice
                    label="Paid by"
                    value={payer}
                    onChange={setPayer}
                    options={participants.map((p) => ({ value: p, label: p }))}
                />
            )}
            <Field
                label="Bill date"
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
            />
            {preview && (
                <Card>
                    <Text style={s.h2}>Everyone’s share</Text>
                    {Object.entries(preview.shares).map(([person, value]) => (
                        <View key={person} style={s.between}>
                            <Text style={s.body}>{person}</Text>
                            <Text style={s.bold}>{money(value)}</Text>
                        </View>
                    ))}
                    <View style={s.line} />
                    <View style={s.between}>
                        <Text style={s.bold}>Total</Text>
                        <Text style={s.h2}>{money(preview.total)}</Text>
                    </View>
                </Card>
            )}
            <Notice>
                This saves a personal bill and adds your balances to the
                tracker. Share individual balances with registered accounts from
                their details.
            </Notice>
            <Field
                label="Bill notes (optional)"
                value={notes}
                onChangeText={setNotes}
                multiline
                maxLength={2000}
            />
            <AttachmentInput
                value={attachment}
                onChange={setAttachment}
                onBusyChange={(busy) => {
                    setReading(busy);
                    props.onBusyChange?.(busy);
                }}
            />
            <Footer
                workspace={workspace}
                error={form.error}
                disabled={reading}
                title="Save bill split"
                onPress={() =>
                    void form.run(async () =>
                        workspace.save(
                            addBill(workspace.state, input()),
                            "Bill split saved",
                        ),
                    )
                }
            />
        </>
    );
}

export function GroupForm(props: Props) {
    const form = useSubmit(props);
    const [photo, setPhoto] = useState<string | null>(null);
    const [reading, setReading] = useState(false);
    const [name, setName] = useState("");
    const [category, setCategory] = useState("Friends");
    const [members, setMembers] = useState("");
    const [description, setDescription] = useState("");
    return (
        <>
            <Field
                label="Group name"
                value={name}
                onChangeText={setName}
                placeholder="The weekend crew"
                maxLength={100}
            />
            <Choice
                label="Category"
                value={category}
                onChange={setCategory}
                options={[
                    "Friends",
                    "Home",
                    "Travel",
                    "School",
                    "Family",
                    "Work",
                    "Events",
                    "Subscriptions",
                    "Other",
                ].map((v) => ({ value: v, label: v }))}
            />
            <Field
                label="Other members"
                value={members}
                onChangeText={setMembers}
                placeholder="Ana, Miguel, Bea"
                hint="Separate names with commas. You are included automatically."
            />
            <Field
                label="Description (optional)"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={1000}
            />
            <Notice>
                Members are names in your personal group. Shared debts require
                an account proposal and acceptance.
            </Notice>
            <PhotoEditor
                value={photo}
                onChange={setPhoto}
                onBusyChange={(busy) => {
                    setReading(busy);
                    props.onBusyChange?.(busy);
                }}
            />
            <Footer
                workspace={props.workspace}
                error={form.error}
                disabled={reading}
                title="Create group"
                onPress={() =>
                    void form.run(async () =>
                        props.workspace.save(
                            addGroup(props.workspace.state, {
                                name,
                                category,
                                image: photo || undefined,
                                description,
                                members: [
                                    "You",
                                    ...names(members).filter(
                                        (p) => p.toLowerCase() !== "you",
                                    ),
                                ],
                            }),
                            "Group created",
                        ),
                    )
                }
            />
        </>
    );
}

export function GoalForm(props: Props & { group: Group }) {
    const form = useSubmit(props);
    const [title, setTitle] = useState("");
    const [target, setTarget] = useState("");
    const [deadline, setDeadline] = useState("");
    return (
        <>
            <Field
                label="Goal title"
                value={title}
                onChangeText={setTitle}
                placeholder="Our next adventure"
                maxLength={160}
            />
            <Field
                label="Target (PHP)"
                value={target}
                onChangeText={setTarget}
                keyboardType="decimal-pad"
            />
            <Field
                label="Deadline (optional)"
                value={deadline}
                onChangeText={setDeadline}
                placeholder="YYYY-MM-DD"
                maxLength={10}
            />
            <Footer
                workspace={props.workspace}
                error={form.error}
                title="Add contribution goal"
                onPress={() =>
                    void form.run(async () =>
                        props.workspace.save(
                            addContributionGoal(
                                props.workspace.state,
                                props.group.id,
                                {
                                    title,
                                    target: parseMoney(target),
                                    deadline: deadline || undefined,
                                },
                            ),
                            "Goal added",
                        ),
                    )
                }
            />
        </>
    );
}

export function ContributionForm(
    props: Props & { group: Group; goalId: string },
) {
    const form = useSubmit(props);
    const [person, setPerson] = useState(props.group.members[0] ?? "You");
    const [amount, setAmount] = useState("");
    const [status, setStatus] = useState<"confirmed" | "pledged">("confirmed");
    const [reference, setReference] = useState("");
    const [date, setDate] = useState(today());
    return (
        <>
            <Choice
                label="Contributor"
                value={person}
                onChange={setPerson}
                options={props.group.members.map((p) => ({
                    value: p,
                    label: p,
                }))}
            />
            <Field
                label="Contribution (PHP)"
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
            />
            <Choice
                label="Status"
                value={status}
                onChange={setStatus}
                options={[
                    { value: "confirmed", label: "Received" },
                    { value: "pledged", label: "Pledged" },
                ]}
            />
            <Field
                label="Reference (optional)"
                value={reference}
                onChangeText={setReference}
                maxLength={100}
            />
            <Field
                label="Contribution date"
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                maxLength={10}
            />
            <Footer
                workspace={props.workspace}
                error={form.error}
                title="Record contribution"
                onPress={() =>
                    void form.run(async () =>
                        props.workspace.save(
                            recordContribution(
                                props.workspace.state,
                                props.group.id,
                                props.goalId,
                                {
                                    person,
                                    amount: parseMoney(amount),
                                    status,
                                    date,
                                    reference: reference || undefined,
                                },
                            ),
                            "Contribution recorded",
                        ),
                    )
                }
            />
        </>
    );
}

export function ReminderForm(props: Props & { debt?: Debt }) {
    const { workspace } = props;
    const { user, session } = useAuth();
    const form = useSubmit(props);
    const [debtId, setDebtId] = useState(props.debt?.id ?? "");
    const debt = workspace.state.debts.find((d) => d.id === debtId);
    const [person, setPerson] = useState(props.debt?.person ?? "");
    const [title, setTitle] = useState(
        props.debt
            ? `A friendly reminder about ${props.debt.description}`
            : "A friendly reminder",
    );
    const [message, setMessage] = useState(
        props.debt
            ? `Hi ${props.debt.person}! Just a friendly reminder about ${props.debt.description} (${money(debtOutstanding(props.debt))}). Thank you!`
            : "",
    );
    const initialTime = scheduleParts(
        new Date(Date.now() + 3600000).toISOString(),
        "Asia/Manila",
    );
    const [date, setDate] = useState(initialTime.date);
    const [time, setTime] = useState(initialTime.time);
    const [timezone, setTimezone] = useState("Asia/Manila");
    const deliveryId = useRef(Crypto.randomUUID());
    const [delivery, setDelivery] = useState<"personal" | "account">(
        props.debt?.shared &&
            props.debt.direction === "lent" &&
            props.debt.status === "acknowledged"
            ? "account"
            : "personal",
    );
    const [scheduleAccount, setScheduleAccount] = useState(false);
    const initialShared = workspace.debts.find(
        (d) => d.id === props.debt?.shared?.id,
    );
    const [recipient, setRecipient] = useState<Account | null>(
        initialShared
            ? { ...initialShared.debtor, email_verified: true }
            : null,
    );
    const [tone, setTone] = useState("polite");
    const delivered = false;
    const [sending, setSending] = useState(false);
    const [deliveryError, setDeliveryError] = useState("");
    const eligible =
        debt?.shared &&
        debt.direction === "lent" &&
        debt.status === "acknowledged";
    async function submit() {
        await form.run(async () => {
            if (!message.trim()) throw new Error("Write a reminder message.");
            if (delivery === "account") {
                const shared = workspace.debts.find(
                    (d) => d.id === debt?.shared?.id,
                );
                if (
                    !eligible ||
                    !user?.email_verified_at ||
                    !shared ||
                    !recipient ||
                    shared.debtor.id !== recipient.id ||
                    shared.creditor.id !== user.id
                )
                    throw new Error(
                        "Select a verified recipient and an accepted outstanding debt owed to you.",
                    );
                const instant = scheduleAccount
                    ? scheduledInstant(date, time, timezone)
                    : undefined;
                setSending(true);
                setDeliveryError("");
                try {
                    await createAccountReminder(
                        session.api,
                        {
                            id: deliveryId.current,
                            person: shared.debtor.display_name,
                            title,
                            message: message.trim(),
                            date,
                            channel: "in-app",
                            status: "scheduled",
                            account: {
                                recipientId: recipient.id,
                                sharedDebtId: shared.id,
                                requestId: deliveryId.current,
                            },
                        },
                        timezone,
                        instant,
                    );
                    await workspace.refresh();
                    workspace.setMessage(
                        scheduleAccount
                            ? "Reminder scheduled for automatic delivery"
                            : "Reminder delivered",
                    );
                    return true;
                } finally {
                    setSending(false);
                }
            }
            if (date < today())
                throw new Error("Choose today or a future date.");
            return workspace.save(
                addReminder(workspace.state, {
                    person: debt?.person ?? person,
                    title,
                    message: message.trim(),
                    date,
                    debtId: debtId || undefined,
                    channel: "in-app",
                }),
                "Personal reminder saved",
            );
        });
    }
    return (
        <>
            {!delivered && (
                <>
                    <Choice
                        label="Reminder recipient"
                        value={delivery}
                        onChange={setDelivery}
                        options={[
                            { value: "personal", label: "Private follow-up" },
                            { value: "account", label: "Registered account" },
                        ]}
                    />
                    {delivery === "account" && (
                        <AccountPicker
                            value={recipient}
                            onChange={(account) => {
                                setRecipient(account);
                                const shared = workspace.debts.find(
                                    (d) =>
                                        d.creditor.id === user?.id &&
                                        d.debtor.id === account?.id &&
                                        d.status === "acknowledged" &&
                                        d.outstanding > 0,
                                );
                                setDebtId(shared ? `linked-${shared.id}` : "");
                                setPerson(account?.display_name ?? "");
                            }}
                        />
                    )}
                    <Choice
                        label="Linked record"
                        value={debtId}
                        onChange={(id) => {
                            setDebtId(id);
                            const record = workspace.state.debts.find(
                                (d) => d.id === id,
                            );
                            if (record) {
                                setPerson(record.person);
                                setTitle(
                                    `A friendly reminder about ${record.description}`,
                                );
                                setMessage(
                                    `Hi ${record.person}! Just a friendly reminder about ${record.description} (${money(debtOutstanding(record))}). Thank you!`,
                                );
                            }
                        }}
                        options={[
                            { value: "", label: "No record" },
                            ...workspace.state.debts
                                .filter(
                                    (d) =>
                                        debtOutstanding(d) > 0 &&
                                        !d.archived &&
                                        (delivery === "personal" ||
                                            (d.shared &&
                                                workspace.debts.some(
                                                    (shared) =>
                                                        shared.id ===
                                                            d.shared?.id &&
                                                        shared.creditor.id ===
                                                            user?.id &&
                                                        shared.debtor.id ===
                                                            recipient?.id &&
                                                        shared.status ===
                                                            "acknowledged",
                                                ))),
                                )
                                .map((d) => ({
                                    value: d.id,
                                    label: `${d.person} · ${d.description}`,
                                })),
                        ]}
                    />
                    {!debt && (
                        <Field
                            label="Person"
                            value={person}
                            onChangeText={setPerson}
                        />
                    )}
                    <Field
                        label="Reminder title"
                        value={title}
                        onChangeText={setTitle}
                        maxLength={180}
                        editable={!delivered}
                    />
                    <Choice
                        label="Tone"
                        value={tone}
                        onChange={(value) => {
                            setTone(value);
                            const name = debt?.person || person || "friend",
                                amount = debt
                                    ? money(debtOutstanding(debt))
                                    : "our balance";
                            setMessage(
                                debt?.direction === "borrowed"
                                    ? `Hi ${name}! Keeping track lang of my remaining ${amount}. I’ll update you about payment. Salamat!`
                                    : value === "casual"
                                      ? `Uy ${name}! Reminder lang sa ${amount} natin. Message mo lang ako kapag may update. Salamat!`
                                      : value === "humorous"
                                        ? `Bes ${name}, nagpa-roll call lang yung ${amount} natin. Pa-update na lang kapag convenient. Salamat!`
                                        : `Hi ${name}! Friendly reminder lang about ${amount}. Please let me know if we need to discuss the payment schedule. Thank you!`,
                            );
                        }}
                        options={[
                            { value: "polite", label: "Polite" },
                            { value: "casual", label: "Casual" },
                            { value: "humorous", label: "Humorous" },
                        ]}
                    />
                    <Field
                        label="Message"
                        value={message}
                        onChangeText={setMessage}
                        multiline
                        maxLength={2000}
                        editable={!delivered}
                    />
                    {(delivery !== "account" || scheduleAccount) && (
                        <>
                            <Field
                                label="Reminder date"
                                value={date}
                                onChangeText={setDate}
                                placeholder="YYYY-MM-DD"
                                maxLength={10}
                                editable={!delivered}
                            />
                            {delivery === "account" && (
                                <>
                                    <Field
                                        label="Reminder time (24-hour)"
                                        value={time}
                                        onChangeText={setTime}
                                        placeholder="HH:mm"
                                        maxLength={5}
                                    />
                                    <Field
                                        label="Time zone"
                                        value={timezone}
                                        onChangeText={setTimezone}
                                        autoCapitalize="none"
                                        hint="IANA time zone, for example Asia/Manila or America/New_York."
                                    />
                                </>
                            )}
                        </>
                    )}
                    {delivery === "account" && (
                        <Choice
                            label="Delivery timing"
                            value={scheduleAccount ? "later" : "now"}
                            onChange={(value) =>
                                setScheduleAccount(value === "later")
                            }
                            options={[
                                { value: "now", label: "Send Now" },
                                {
                                    value: "later",
                                    label: "Schedule for Later",
                                },
                            ]}
                        />
                    )}
                    <Button
                        title="Copy message"
                        icon="copy"
                        secondary
                        onPress={() =>
                            void copyText(message)
                                .then(() =>
                                    workspace.setMessage("Message copied"),
                                )
                                .catch((e) =>
                                    setDeliveryError(describeError(e)),
                                )
                        }
                    />
                    <Button
                        title="Share message"
                        icon="send"
                        secondary
                        onPress={() =>
                            void Share.share({ message }).catch((e) =>
                                setDeliveryError(describeError(e)),
                            )
                        }
                    />
                </>
            )}
            <Notice>
                {delivered
                    ? "Your reminder was delivered. Save its history below; retrying will not send it again."
                    : delivery === "account" && !scheduleAccount
                      ? "This delivers your message to the other person’s in-app feed and enabled device notifications."
                      : delivery === "account"
                        ? "UtangPH delivers automatically at your chosen date and time, even when your app is closed. The recipient gets an in-app notification and enabled mobile push alerts. Reminders for the same debt are spaced at least an hour apart."
                        : "This is a private follow-up. Copy or share the message yourself."}
            </Notice>
            <Notice error>{deliveryError}</Notice>
            <Footer
                workspace={workspace}
                error={form.error}
                title={
                    sending
                        ? "Sending…"
                        : delivered
                          ? "Save delivery history"
                          : delivery === "account" && !scheduleAccount
                            ? "Send reminder"
                            : "Schedule reminder"
                }
                disabled={sending}
                onPress={() => void submit()}
            />
        </>
    );
}
