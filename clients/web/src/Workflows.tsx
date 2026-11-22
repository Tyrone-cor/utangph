import { scheduleParts, scheduledInstant } from "../../shared/reminders";
import type { Reminder } from "./finance";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Icon } from "./Icons";
import {
    addDebt,
    updateDebt,
    addGroup,
    addBill,
    calculateSplit,
    recordPayment,
    confirmPayment,
    disputePayment,
    addReminder,
    cancelDebt,
    archiveDebt,
    debtOutstanding,
    confirmedTotal,
    submittedTotal,
    debtStatus,
    formatMoney as money,
    formatDate,
    parseMoney,
    today,
    shiftDate,
} from "./finance";
import type {
    AppState,
    Debt,
    Attachment,
    SplitInput,
    SplitResult,
    BillItem,
} from "./finance";

export type WorkflowProps = {
    state: AppState;
    onSave: (state: AppState, message: string) => void;
    onClose: () => void;
};
function Field({
    label,
    children,
    hint,
}: {
    label: string;
    children: ReactNode;
    hint?: string;
}) {
    return (
        <label className="field-label">
            <span>{label}</span>
            {children}
            {hint && <small>{hint}</small>}
        </label>
    );
}
function Heading({
    icon,
    title,
    description,
}: {
    icon: string;
    title: string;
    description: string;
}) {
    return (
        <div className="modal-heading">
            <span className="action-icon">
                <Icon name={icon} />
            </span>
            <h2>{title}</h2>
            <p>{description}</p>
        </div>
    );
}
function Actions({
    onClose,
    label,
    disabled = false,
}: {
    onClose: () => void;
    label: string;
    disabled?: boolean;
}) {
    return (
        <div className="form-actions">
            <button
                className="button secondary"
                type="button"
                onClick={onClose}
            >
                Cancel
            </button>
            <button className="button primary" disabled={disabled}>
                {label}
                <Icon name="arrow" size={16} />
            </button>
        </div>
    );
}
function ErrorNotice({ error }: { error: string }) {
    return error ? (
        <div className="notice error" role="alert">
            {error}
        </div>
    ) : null;
}
export function AttachmentInput({
    value,
    onChange,
    onError,
}: {
    value?: Attachment;
    onChange: (a?: Attachment) => void;
    onError: (e: string) => void;
}) {
    return (
        <div className="attachment-input">
            <label className="field-label">
                <span>
                    <Icon name="paperclip" size={15} /> Receipt or attachment{" "}
                    <small>(optional)</small>
                </span>
                <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (
                            f.size > 600 * 1024 ||
                            ![
                                "image/jpeg",
                                "image/png",
                                "image/webp",
                                "application/pdf",
                            ].includes(f.type)
                        ) {
                            onError(
                                "Choose a JPG, PNG, WebP, or PDF under 600 KB.",
                            );
                            e.target.value = "";
                            return;
                        }
                        const reader = new FileReader();
                        reader.onload = () =>
                            onChange({
                                name: f.name.slice(0, 160),
                                data: String(reader.result),
                            });
                        reader.onerror = () =>
                            onError("The file could not be read.");
                        reader.readAsDataURL(f);
                    }}
                />
            </label>
            {value && (
                <div className="receipt-selection">
                    <Icon name="file" size={16} />
                    <span>{value.name}</span>
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => onChange(undefined)}
                    >
                        Remove
                    </button>
                </div>
            )}
            <small>JPG, PNG, WebP or PDF · up to 600 KB</small>
        </div>
    );
}
const value = (data: FormData, key: string) =>
    String(data.get(key) ?? "").trim();

export function DebtForm({
    state,
    debt,
    onSave,
    onClose,
}: WorkflowProps & { debt?: Debt }) {
    const [direction, setDirection] = useState(debt?.direction ?? "lent"),
        [attachment, setAttachment] = useState(debt?.attachment),
        [error, setError] = useState("");
    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        try {
            const input = {
                person: value(d, "person"),
                description: value(d, "description"),
                direction,
                amount: parseMoney(value(d, "amount")),
                date: value(d, "date"),
                dueDate: value(d, "dueDate") || undefined,
                groupId: value(d, "groupId") || undefined,
                notes: value(d, "notes") || undefined,
                attachment,
            };
            onSave(
                debt
                    ? updateDebt(state, debt.id, input)
                    : addDebt(state, input),
                debt
                    ? "Utang updated. History preserved."
                    : "Utang added successfully!",
            );
        } catch (f) {
            setError((f as Error).message);
        }
    }
    return (
        <>
            <Heading
                icon="coins"
                title={
                    debt ? "Edit utang" : "A little record. A lot less worry."
                }
                description={
                    debt
                        ? "Update the details while preserving payment history."
                        : "Keep track of money lent or borrowed, without the awkwardness."
                }
            />
            <form onSubmit={submit}>
                <div className="tabs direction-tabs">
                    <button
                        type="button"
                        className={direction === "lent" ? "active" : ""}
                        disabled={Boolean(debt?.payments.length)}
                        onClick={() => setDirection("lent")}
                    >
                        <Icon name="down" size={16} />I lent money
                    </button>
                    <button
                        type="button"
                        className={direction === "borrowed" ? "active" : ""}
                        disabled={Boolean(debt?.payments.length)}
                        onClick={() => setDirection("borrowed")}
                    >
                        <Icon name="up" size={16} />I borrowed money
                    </button>
                </div>
                <div className="form-grid">
                    <Field
                        label={
                            direction === "lent"
                                ? "Who owes you?"
                                : "Who do you owe?"
                        }
                    >
                        <input
                            className="field"
                            autoFocus
                            name="person"
                            defaultValue={debt?.person}
                            placeholder="e.g. Juan Dela Cruz"
                            required
                            maxLength={80}
                        />
                    </Field>
                    <Field label="Amount (₱)">
                        <input
                            className="field"
                            inputMode="decimal"
                            name="amount"
                            defaultValue={
                                debt ? (debt.amount / 100).toFixed(2) : ""
                            }
                            placeholder="0.00"
                            required
                        />
                    </Field>
                    <Field label="What was it for?">
                        <input
                            className="field"
                            name="description"
                            defaultValue={debt?.description}
                            placeholder="e.g. Dinner at Jollibee"
                            required
                            maxLength={180}
                        />
                    </Field>
                    <Field label="Group (optional)">
                        <select
                            className="field"
                            name="groupId"
                            defaultValue={debt?.groupId ?? ""}
                        >
                            <option value="">Personal utang</option>
                            {state.groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Transaction date">
                        <input
                            className="field"
                            name="date"
                            type="date"
                            defaultValue={debt?.date ?? today()}
                            required
                        />
                    </Field>
                    <Field label="Due date (optional)">
                        <input
                            className="field"
                            name="dueDate"
                            type="date"
                            defaultValue={debt?.dueDate}
                        />
                    </Field>
                </div>
                <Field label="Notes (optional)">
                    <textarea
                        className="field"
                        name="notes"
                        defaultValue={debt?.notes}
                        rows={3}
                        maxLength={2000}
                        placeholder="Anything you’d like to remember…"
                    />
                </Field>
                <AttachmentInput
                    value={attachment}
                    onChange={setAttachment}
                    onError={setError}
                />
                <p className="info-note">
                    <Icon name="lock" size={16} /> This is a private record. No
                    one is notified or asked to acknowledge it.
                </p>
                <ErrorNotice error={error} />
                <Actions
                    onClose={onClose}
                    label={debt ? "Save changes" : "Add utang"}
                />
            </form>
        </>
    );
}

export function SplitBillForm({
    state,
    onSave,
    onClose,
    initialGroupId,
}: WorkflowProps & { initialGroupId?: string }) {
    const initial = state.groups.find((g) => g.id === initialGroupId);
    const [groupId, setGroupId] = useState(initialGroupId ?? ""),
        [participants, setParticipants] = useState(
            initial?.members ?? ["You", ""],
        ),
        [amount, setAmount] = useState(""),
        [fee, setFee] = useState(""),
        [discount, setDiscount] = useState(""),
        [mode, setMode] = useState<SplitInput["mode"]>("equal"),
        [custom, setCustom] = useState<string[]>([]),
        [percents, setPercents] = useState<string[]>([]),
        [items, setItems] = useState<
            { name: string; amount: string; people: number[] }[]
        >([{ name: "", amount: "", people: [0, 1] }]),
        [payers, setPayers] = useState<{ person: number; amount: string }[]>([
            { person: 0, amount: "" },
        ]),
        [attachment, setAttachment] = useState<Attachment>(),
        [error, setError] = useState("");
    let input: SplitInput | undefined,
        result: SplitResult | undefined,
        previewError = "";
    try {
        const cents = parseMoney(amount),
            feeCents = fee ? parseMoney(fee) : 0,
            discountCents = discount ? parseMoney(discount) : 0;
        input = {
            amount: cents,
            participants: participants.map((p) => p.trim()),
            mode,
            fee: feeCents,
            discount: discountCents,
            customAmounts:
                mode === "custom"
                    ? Object.fromEntries(
                          participants.map((p, i) => [
                              p.trim(),
                              parseMoney(custom[i] || "0"),
                          ]),
                      )
                    : undefined,
            percentages:
                mode === "percentage"
                    ? Object.fromEntries(
                          participants.map((p, i) => [
                              p.trim(),
                              Number(percents[i] || 0),
                          ]),
                      )
                    : undefined,
            items:
                mode === "itemized"
                    ? items.map((item) => ({
                          name: item.name,
                          amount: parseMoney(item.amount),
                          participants: item.people
                              .map((i) => participants[i]?.trim())
                              .filter(Boolean),
                      }))
                    : undefined,
            payers: payers.map((p) => ({
                person: participants[p.person]?.trim() ?? "",
                amount:
                    payers.length === 1 && !p.amount
                        ? cents + feeCents - discountCents
                        : parseMoney(p.amount),
            })),
        };
        result = calculateSplit(input);
    } catch (f) {
        previewError = (f as Error).message;
    }
    function changeNames(index: number, name: string) {
        setParticipants(participants.map((p, i) => (i === index ? name : p)));
    }
    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        try {
            if (!input || !result) throw new Error(previewError);
            const d = new FormData(e.currentTarget);
            onSave(
                addBill(state, {
                    ...input,
                    title: value(d, "title"),
                    date: value(d, "date"),
                    notes: value(d, "notes") || undefined,
                    groupId: groupId || undefined,
                    attachment,
                }),
                "Your bill has been split successfully.",
            );
        } catch (f) {
            setError((f as Error).message);
        }
    }
    return (
        <>
            <Heading
                icon="split"
                title="Good times. Fair shares."
                description="One clear breakdown for everyone at the table."
            />
            <form onSubmit={submit}>
                <div className="form-grid">
                    <Field label="Bill name">
                        <input
                            className="field"
                            name="title"
                            required
                            maxLength={160}
                            placeholder="e.g. Dinner at Jollibee"
                            autoFocus
                        />
                    </Field>
                    <Field label="Group (optional)">
                        <select
                            className="field"
                            value={groupId}
                            onChange={(e) => {
                                setGroupId(e.target.value);
                                const g = state.groups.find(
                                    (g) => g.id === e.target.value,
                                );
                                if (g) {
                                    setParticipants(g.members);
                                    setPayers([{ person: 0, amount: "" }]);
                                    setItems([
                                        {
                                            name: "",
                                            amount: "",
                                            people: g.members.map((_, i) => i),
                                        },
                                    ]);
                                }
                            }}
                        >
                            <option value="">Personal split</option>
                            {state.groups.map((g) => (
                                <option value={g.id} key={g.id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Bill subtotal (₱)">
                        <input
                            className="field"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            inputMode="decimal"
                            placeholder="0.00"
                            required
                        />
                    </Field>
                    <Field label="Bill date">
                        <input
                            className="field"
                            name="date"
                            type="date"
                            defaultValue={today()}
                            required
                        />
                    </Field>
                    <Field label="Service fees / tips (₱)">
                        <input
                            className="field"
                            value={fee}
                            onChange={(e) => setFee(e.target.value)}
                            inputMode="decimal"
                            placeholder="0.00"
                        />
                    </Field>
                    <Field label="Discount (₱)">
                        <input
                            className="field"
                            value={discount}
                            onChange={(e) => setDiscount(e.target.value)}
                            inputMode="decimal"
                            placeholder="0.00"
                        />
                    </Field>
                </div>
                <div className="form-section">
                    <h3>How should we split it?</h3>
                    <div className="tabs">
                        {[
                            { id: "equal", label: "Equally" },
                            { id: "custom", label: "Custom amounts" },
                            { id: "percentage", label: "Percentages" },
                            { id: "itemized", label: "By item" },
                        ].map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                className={mode === t.id ? "active" : ""}
                                onClick={() =>
                                    setMode(t.id as SplitInput["mode"])
                                }
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                    <small className="field-hint">
                        Fees and discounts are allocated proportionally to each
                        person’s subtotal share.
                    </small>
                </div>
                <div className="form-section">
                    <h3>Who’s sharing?</h3>
                    <p className="field-hint">
                        Choose only the people involved. Remove anyone who isn’t
                        sharing this expense.
                    </p>
                    {participants.map((p, i) => (
                        <div className="participant-row" key={i}>
                            <Field
                                label={i === 0 ? "You" : `Participant ${i + 1}`}
                            >
                                <input
                                    className="field"
                                    aria-label={
                                        i === 0
                                            ? "Your participant name"
                                            : `Participant ${i + 1} name`
                                    }
                                    value={p}
                                    onChange={(e) =>
                                        changeNames(i, e.target.value)
                                    }
                                    required
                                    maxLength={80}
                                    readOnly={i === 0}
                                    placeholder="Friend’s name"
                                />
                            </Field>
                            {mode === "custom" && (
                                <Field label="Subtotal share (₱)">
                                    <input
                                        className="field"
                                        aria-label={`Share for ${p || i + 1}`}
                                        inputMode="decimal"
                                        value={custom[i] ?? ""}
                                        onChange={(e) =>
                                            setCustom(
                                                Array.from(
                                                    {
                                                        length: participants.length,
                                                    },
                                                    (_, j) =>
                                                        j === i
                                                            ? e.target.value
                                                            : (custom[j] ?? ""),
                                                ),
                                            )
                                        }
                                        required
                                    />
                                </Field>
                            )}
                            {mode === "percentage" && (
                                <Field label="Share (%)">
                                    <input
                                        className="field"
                                        aria-label={`Percentage for ${p || i + 1}`}
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={percents[i] ?? ""}
                                        onChange={(e) =>
                                            setPercents(
                                                Array.from(
                                                    {
                                                        length: participants.length,
                                                    },
                                                    (_, j) =>
                                                        j === i
                                                            ? e.target.value
                                                            : (percents[j] ??
                                                              ""),
                                                ),
                                            )
                                        }
                                        required
                                    />
                                </Field>
                            )}
                            {i > 0 && participants.length > 2 && (
                                <button
                                    className="icon-button"
                                    type="button"
                                    aria-label={`Remove participant ${i + 1}`}
                                    onClick={() => {
                                        setParticipants(
                                            participants.filter(
                                                (_, j) => j !== i,
                                            ),
                                        );
                                        setCustom(
                                            custom.filter((_, j) => j !== i),
                                        );
                                        setPercents(
                                            percents.filter((_, j) => j !== i),
                                        );
                                        setPayers([{ person: 0, amount: "" }]);
                                        setItems([
                                            {
                                                name: "",
                                                amount: "",
                                                people: participants
                                                    .filter((_, j) => j !== i)
                                                    .map((_, j) => j),
                                            },
                                        ]);
                                    }}
                                >
                                    <Icon name="close" size={17} />
                                </button>
                            )}
                        </div>
                    ))}
                    <button
                        className="text-button"
                        type="button"
                        onClick={() => setParticipants([...participants, ""])}
                        disabled={participants.length >= 20}
                    >
                        <Icon name="plus" size={16} />
                        Add participant
                    </button>
                </div>
                {mode === "itemized" && (
                    <div className="form-section">
                        <h3>What’s on the receipt?</h3>
                        {items.map((item, i) => (
                            <fieldset className="split-item" key={i}>
                                <legend>Item {i + 1}</legend>
                                <div className="form-grid">
                                    <Field label="Item name">
                                        <input
                                            className="field"
                                            value={item.name}
                                            onChange={(e) =>
                                                setItems(
                                                    items.map((x, j) =>
                                                        i === j
                                                            ? {
                                                                  ...x,
                                                                  name: e.target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                            required
                                            maxLength={100}
                                        />
                                    </Field>
                                    <Field label="Item amount (₱)">
                                        <input
                                            className="field"
                                            value={item.amount}
                                            inputMode="decimal"
                                            onChange={(e) =>
                                                setItems(
                                                    items.map((x, j) =>
                                                        i === j
                                                            ? {
                                                                  ...x,
                                                                  amount: e
                                                                      .target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                            required
                                        />
                                    </Field>
                                </div>
                                <span className="field-hint">Shared by</span>
                                <div className="checkbox-group">
                                    {participants.map((p, j) => (
                                        <label key={j}>
                                            <input
                                                type="checkbox"
                                                checked={item.people.includes(
                                                    j,
                                                )}
                                                onChange={() =>
                                                    setItems(
                                                        items.map((x, k) =>
                                                            k === i
                                                                ? {
                                                                      ...x,
                                                                      people: x.people.includes(
                                                                          j,
                                                                      )
                                                                          ? x.people.filter(
                                                                                (
                                                                                    n,
                                                                                ) =>
                                                                                    n !==
                                                                                    j,
                                                                            )
                                                                          : [
                                                                                ...x.people,
                                                                                j,
                                                                            ],
                                                                  }
                                                                : x,
                                                        ),
                                                    )
                                                }
                                            />
                                            {p || `Person ${j + 1}`}
                                        </label>
                                    ))}
                                </div>
                                {items.length > 1 && (
                                    <button
                                        type="button"
                                        className="text-button danger"
                                        onClick={() =>
                                            setItems(
                                                items.filter((_, j) => j !== i),
                                            )
                                        }
                                    >
                                        Remove item
                                    </button>
                                )}
                            </fieldset>
                        ))}
                        <button
                            className="text-button"
                            type="button"
                            onClick={() =>
                                setItems([
                                    ...items,
                                    {
                                        name: "",
                                        amount: "",
                                        people: participants.map((_, i) => i),
                                    },
                                ])
                            }
                        >
                            <Icon name="plus" size={16} /> Add item
                        </button>
                    </div>
                )}
                <div className="form-section">
                    <h3>Who paid initially?</h3>
                    {payers.map((p, i) => (
                        <div className="participant-row" key={i}>
                            <Field label={`Payer ${i + 1}`}>
                                <select
                                    className="field"
                                    value={p.person}
                                    onChange={(e) =>
                                        setPayers(
                                            payers.map((x, j) =>
                                                j === i
                                                    ? {
                                                          ...x,
                                                          person: Number(
                                                              e.target.value,
                                                          ),
                                                      }
                                                    : x,
                                            ),
                                        )
                                    }
                                >
                                    {participants.map((name, j) => (
                                        <option key={j} value={j}>
                                            {name || `Person ${j + 1}`}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Amount paid (₱)">
                                <input
                                    className="field"
                                    inputMode="decimal"
                                    placeholder={
                                        payers.length === 1
                                            ? "Full adjusted total"
                                            : "0.00"
                                    }
                                    value={p.amount}
                                    onChange={(e) =>
                                        setPayers(
                                            payers.map((x, j) =>
                                                j === i
                                                    ? {
                                                          ...x,
                                                          amount: e.target
                                                              .value,
                                                      }
                                                    : x,
                                            ),
                                        )
                                    }
                                    required={payers.length > 1}
                                />
                            </Field>
                            {payers.length > 1 && (
                                <button
                                    type="button"
                                    className="icon-button"
                                    aria-label={`Remove payer ${i + 1}`}
                                    onClick={() =>
                                        setPayers(
                                            payers.filter((_, j) => i !== j),
                                        )
                                    }
                                >
                                    <Icon name="close" size={17} />
                                </button>
                            )}
                        </div>
                    ))}
                    <button
                        className="text-button"
                        type="button"
                        disabled={payers.length >= participants.length}
                        onClick={() =>
                            setPayers([
                                ...payers,
                                {
                                    person: participants.findIndex(
                                        (_, i) =>
                                            !payers.some((p) => p.person === i),
                                    ),
                                    amount: "",
                                },
                            ])
                        }
                    >
                        <Icon name="plus" size={16} />
                        Add another payer
                    </button>
                </div>
                <div className="split-preview" aria-live="polite">
                    <h3>
                        <Icon name="receipt" size={18} /> Your split, at a
                        glance
                    </h3>
                    {result ? (
                        <>
                            <div className="preview-total">
                                <span>
                                    Total expense · {participants.length} people
                                </span>
                                <strong>{money(result.total)}</strong>
                            </div>
                            <div className="preview-row header">
                                <span>Person</span>
                                <span>Share</span>
                                <span>Paid initially</span>
                            </div>
                            {participants.map((p) => (
                                <div className="preview-row" key={p}>
                                    <b>{p}</b>
                                    <span>
                                        {money(result!.shares[p.trim()] ?? 0)}
                                    </span>
                                    <span>
                                        {money(result!.paid[p.trim()] ?? 0)}
                                    </span>
                                </div>
                            ))}
                            <h4>Simplified settlement plan</h4>
                            {result.transfers.map((t, i) => (
                                <div className="transfer-row" key={i}>
                                    <span>{t.from}</span>
                                    <Icon name="arrow" size={14} />
                                    <span>{t.to}</span>
                                    <b>{money(t.amount)}</b>
                                </div>
                            ))}
                            {!result.transfers.length && (
                                <p>Everyone has paid their share.</p>
                            )}
                            <small>
                                Every centavo accounted for. Shares always equal
                                the total.
                            </small>
                        </>
                    ) : (
                        <p>
                            {amount
                                ? previewError
                                : "Enter the bill amount and participants to see your live breakdown."}
                        </p>
                    )}
                </div>
                <Field label="Notes (optional)">
                    <textarea
                        className="field"
                        name="notes"
                        rows={2}
                        maxLength={2000}
                    />
                </Field>
                <AttachmentInput
                    value={attachment}
                    onChange={setAttachment}
                    onError={setError}
                />
                <div className="info-note">
                    <Icon name="lock" size={16} /> Saves your bill and related
                    private utang records. No payment is transferred.
                </div>
                <ErrorNotice error={error} />
                <Actions
                    onClose={onClose}
                    label="Save split bill"
                    disabled={!result}
                />
            </form>
        </>
    );
}

export function GroupForm({ state, onSave, onClose }: WorkflowProps) {
    const [members, setMembers] = useState(["You", ""]),
        [error, setError] = useState(""),
        [image, setImage] = useState<Attachment>();
    return (
        <>
            <Heading
                icon="groups"
                title="Your people. Your little plans."
                description="A home for shared expenses, big trips, and everyday things."
            />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    try {
                        onSave(
                            addGroup(state, {
                                name: value(d, "name"),
                                category: value(d, "category"),
                                description: value(d, "description"),
                                members,
                                image: image?.data,
                            }),
                            "Group created!",
                        );
                    } catch (f) {
                        setError((f as Error).message);
                    }
                }}
            >
                <div className="form-grid">
                    <Field label="Group name">
                        <input
                            className="field"
                            autoFocus
                            name="name"
                            placeholder="e.g. Barkada Trip"
                            required
                            maxLength={100}
                        />
                    </Field>
                    <Field label="Category">
                        <select className="field" name="category">
                            {[
                                "Travel",
                                "Home",
                                "School",
                                "Family",
                                "Work",
                                "Events",
                                "Subscriptions",
                                "Other",
                            ].map((c) => (
                                <option key={c}>{c}</option>
                            ))}
                        </select>
                    </Field>
                </div>
                <Field label="A little about this group (optional)">
                    <textarea
                        className="field"
                        name="description"
                        placeholder="What are we planning?"
                        rows={2}
                        maxLength={1000}
                    />
                </Field>
                <h3 className="subheading">Who’s coming along?</h3>
                {members.map((m, i) => (
                    <div className="participant-row" key={i}>
                        <Field label={i === 0 ? "You" : `Member ${i + 1}`}>
                            <input
                                className="field"
                                value={m}
                                readOnly={i === 0}
                                onChange={(e) =>
                                    setMembers(
                                        members.map((x, j) =>
                                            j === i ? e.target.value : x,
                                        ),
                                    )
                                }
                                required
                                maxLength={80}
                                placeholder="Member’s name"
                            />
                        </Field>
                        {i > 0 && members.length > 2 && (
                            <button
                                className="icon-button"
                                type="button"
                                aria-label={`Remove member ${i + 1}`}
                                onClick={() =>
                                    setMembers(
                                        members.filter((_, j) => j !== i),
                                    )
                                }
                            >
                                <Icon name="close" size={17} />
                            </button>
                        )}
                    </div>
                ))}
                <button
                    className="text-button"
                    type="button"
                    onClick={() => setMembers([...members, ""])}
                    disabled={members.length >= 20}
                >
                    <Icon name="plus" size={16} /> Add member
                </button>
                <Field label="Group photo (optional)">
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (
                                f.size > 400000 ||
                                ![
                                    "image/jpeg",
                                    "image/png",
                                    "image/webp",
                                ].includes(f.type)
                            ) {
                                setError(
                                    "Use a JPG, PNG or WebP photo under 400 KB.",
                                );
                                return;
                            }
                            const r = new FileReader();
                            r.onload = () =>
                                setImage({
                                    name: f.name,
                                    data: String(r.result),
                                });
                            r.readAsDataURL(f);
                        }}
                    />
                </Field>
                <div className="info-note">
                    <Icon name="info" size={16} /> Members are names in your
                    private records. Online invitations and shared account
                    access are not yet available.
                </div>
                <ErrorNotice error={error} />
                <Actions onClose={onClose} label="Create group" />
            </form>
        </>
    );
}

export function PaymentForm({
    state,
    debt: initial,
    onSave,
    onClose,
}: WorkflowProps & { debt: Debt }) {
    const [id, setId] = useState(initial.id),
        [attachment, setAttachment] = useState<Attachment>(),
        [error, setError] = useState(""),
        [pending, setPending] = useState(false);
    const debt = state.debts.find((d) => d.id === id)!,
        available = debtOutstanding(debt) - submittedTotal(debt);
    return (
        <>
            <Heading
                icon="wallet"
                title="One step closer to settled."
                description="Record a payment you’ve already made or received."
            />
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    try {
                        const date = value(d, "date");
                        if (date > today() || date < debt.date)
                            throw new Error(
                                "Payment date must be between the transaction date and today.",
                            );
                        onSave(
                            recordPayment(
                                state,
                                id,
                                {
                                    amount: parseMoney(value(d, "amount")),
                                    method: value(d, "method"),
                                    date,
                                    reference:
                                        value(d, "reference") || undefined,
                                    attachment,
                                },
                                pending ? "submit" : "self",
                            ),
                            pending
                                ? "Payment saved for your review."
                                : "Payment recorded. Balances updated.",
                        );
                    } catch (f) {
                        setError((f as Error).message);
                    }
                }}
            >
                <Field label="Which balance?">
                    <select
                        className="field"
                        value={id}
                        onChange={(e) => setId(e.target.value)}
                    >
                        {state.debts
                            .filter((d) => debtOutstanding(d) > 0)
                            .map((d) => (
                                <option value={d.id} key={d.id}>
                                    {d.person} — {d.description}
                                </option>
                            ))}
                    </select>
                </Field>
                <div className="payment-outstanding">
                    <span>Outstanding balance</span>
                    <strong>{money(debtOutstanding(debt))}</strong>
                    <small>
                        {debt.direction === "lent"
                            ? `${debt.person} owes you`
                            : `You owe ${debt.person}`}
                    </small>
                </div>
                <div className="payment-provider-label">
                    <span className="payment-brand gcash">G</span>
                    <span className="payment-brand maya">m</span>
                    <p>
                        Use your preferred payment app, then record it here.
                        <br />
                        <b>UtangPH does not transfer or hold money.</b>
                    </p>
                </div>
                <div className="form-grid" key={id}>
                    <Field label="Payment amount (₱)">
                        <input
                            className="field"
                            name="amount"
                            inputMode="decimal"
                            defaultValue={(available / 100).toFixed(2)}
                            required
                        />
                    </Field>
                    <Field label="Payment method">
                        <select className="field" name="method">
                            {[
                                "GCash",
                                "Maya",
                                "Bank Transfer",
                                "Cash",
                                "Other",
                            ].map((m) => (
                                <option key={m}>{m}</option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Payment date">
                        <input
                            className="field"
                            name="date"
                            type="date"
                            defaultValue={today()}
                            min={debt.date}
                            max={today()}
                            required
                        />
                    </Field>
                    <Field label="Reference number (optional)">
                        <input
                            className="field"
                            name="reference"
                            maxLength={100}
                            placeholder="Transaction reference"
                        />
                    </Field>
                </div>
                <AttachmentInput
                    value={attachment}
                    onChange={setAttachment}
                    onError={setError}
                />
                <label className="checkbox-label">
                    <input
                        type="checkbox"
                        checked={pending}
                        onChange={(e) => setPending(e.target.checked)}
                    />{" "}
                    Save as pending for my review
                </label>
                <div className="info-note">
                    <Icon name="info" size={16} />
                    {pending
                        ? "Pending evidence does not reduce your balance. Confirm receipt in transaction details after checking the payment."
                        : "This is a self-recorded payment in your private ledger. A receipt does not independently verify a transfer."}
                </div>
                <ErrorNotice error={error} />
                <Actions
                    onClose={onClose}
                    label={pending ? "Save pending payment" : "Record payment"}
                    disabled={available <= 0}
                />
            </form>
        </>
    );
}

function reminderText(debt: Debt | undefined, person: string, tone: string) {
    const name = person || "friend",
        amount = debt ? money(debtOutstanding(debt)) : "our balance",
        description = debt ? ` for ${debt.description}` : "";
    if (debt?.direction === "borrowed")
        return `Hi ${name}! Keeping track lang of my remaining ${amount}${description}. I’ll update you about payment. Salamat!`;
    return tone === "casual"
        ? `Uy ${name}! Reminder lang sa ${amount} natin${description}. Message mo lang ako kapag may update. Salamat!`
        : tone === "humorous"
          ? `Bes ${name}, nagpa-roll call lang yung ${amount} natin${description}. 😄 Pa-update na lang kapag convenient. Salamat!`
          : `Hi ${name}! Friendly reminder lang about ${amount}${description}. Please let me know if we need to discuss the payment schedule. Thank you!`;
}
export interface ReminderAccountDelivery {
    create: (
        reminder: Reminder,
        timezone: string,
        scheduledAt?: string,
    ) => Promise<void>;
    picker: ReactNode;
    recipient: { id: string; name: string } | null;
    debts: Debt[];
    verified: boolean;
    initialDebtId?: string;
}
export function ReminderForm({
    state,
    debt: initial,
    onSave,
    onClose,
    accountDelivery,
}: WorkflowProps & { debt?: Debt; accountDelivery?: ReminderAccountDelivery }) {
    const [id, setId] = useState(initial?.id ?? ""),
        [person, setPerson] = useState(initial?.person ?? ""),
        [tone, setTone] = useState("polite"),
        [message, setMessage] = useState(
            reminderText(initial, initial?.person ?? "", "polite"),
        ),
        [error, setError] = useState(""),
        [copied, setCopied] = useState(false),
        [delivery, setDelivery] = useState(
            accountDelivery?.initialDebtId ? "account" : "private",
        );
    const [timing, setTiming] = useState("now");
    const [timezone, setTimezone] = useState("Asia/Manila");
    const [busy, setBusy] = useState(false);
    const active = useRef(false);
    const requestId = useRef(crypto.randomUUID());
    const nextTime = scheduleParts(
        new Date(Date.now() + 3600000).toISOString(),
        "Asia/Manila",
    );
    const isAccount = delivery === "account";
    useEffect(() => {
        if (!isAccount || !accountDelivery) return;
        const next =
            accountDelivery.debts.find(
                (item) => item.id === accountDelivery.initialDebtId,
            ) ?? accountDelivery.debts[0];
        setId(next?.id ?? "");
        setPerson(accountDelivery.recipient?.name ?? "");
        setMessage(
            reminderText(next, accountDelivery.recipient?.name ?? "", tone),
        );
        setCopied(false);
    }, [isAccount, accountDelivery?.recipient?.id]);
    const debt = state.debts.find((d) => d.id === id);
    return (
        <>
            <Heading
                icon="bell"
                title="A friendly little nudge."
                description="Keep the friendship. Skip the awkwardness."
            />
            <form
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (active.current) return;
                    const d = new FormData(e.currentTarget);
                    try {
                        const date = isAccount ? today() : value(d, "date");
                        if (!isAccount && date < today())
                            throw new Error("Choose today or a future date.");
                        if (!message.trim())
                            throw new Error("Write a reminder message.");
                        if (
                            isAccount &&
                            (!accountDelivery?.verified ||
                                !accountDelivery.recipient ||
                                !debt?.shared ||
                                !accountDelivery.debts.some(
                                    (item) => item.id === id,
                                ))
                        )
                            throw new Error(
                                "Select a verified recipient and an accepted shared debt with an outstanding balance. Verify your own email before sending account reminders.",
                            );
                        const next = addReminder(state, {
                            person,
                            title: debt?.description || "Friendly follow-up",
                            debtId: isAccount ? undefined : id || undefined,
                            message: message.trim(),
                            date,
                            channel: "in-app",
                            account:
                                isAccount &&
                                accountDelivery?.recipient &&
                                debt?.shared
                                    ? {
                                          recipientId:
                                              accountDelivery.recipient.id,
                                          sharedDebtId: debt.shared.id,
                                          requestId: requestId.current,
                                      }
                                    : undefined,
                        });
                        if (isAccount && accountDelivery) {
                            const local = value(d, "scheduled_local").split(
                                "T",
                            );
                            const instant =
                                timing === "later"
                                    ? scheduledInstant(
                                          local[0],
                                          local[1],
                                          timezone,
                                      )
                                    : undefined;
                            active.current = true;
                            setBusy(true);
                            await accountDelivery.create(
                                next.reminders[0],
                                timezone,
                                instant,
                            );
                        } else
                            onSave(
                                next,
                                "Reminder scheduled in your workspace.",
                            );
                    } catch (f) {
                        setError((f as Error).message);
                    } finally {
                        active.current = false;
                        setBusy(false);
                    }
                }}
            >
                {accountDelivery && (
                    <Field label="Reminder recipient">
                        <select
                            className="field"
                            value={delivery}
                            onChange={(event) => {
                                setDelivery(event.target.value);
                                setId("");
                                setPerson("");
                                setMessage(reminderText(undefined, "", tone));
                                setCopied(false);
                                setError("");
                            }}
                        >
                            <option value="private">
                                Private follow-up / manual contact
                            </option>
                            <option value="account">
                                Registered UtangPH account
                            </option>
                        </select>
                    </Field>
                )}
                {isAccount && accountDelivery && (
                    <>
                        {accountDelivery.picker}
                        {!accountDelivery.verified && (
                            <p className="notice">
                                Verify your email in Account settings before
                                sending reminders to another account.
                            </p>
                        )}
                        {accountDelivery.recipient &&
                            !accountDelivery.debts.length && (
                                <p className="notice">
                                    There is no accepted shared debt with an
                                    outstanding balance where this account owes
                                    you money. Link a debt in Utang Tracker and
                                    ask them to accept it first.
                                </p>
                            )}
                    </>
                )}
                <div className="form-grid">
                    <Field label="Related utang">
                        <select
                            className="field"
                            value={id}
                            onChange={(e) => {
                                const d = state.debts.find(
                                    (d) => d.id === e.target.value,
                                );
                                setId(e.target.value);
                                setPerson(
                                    isAccount
                                        ? (accountDelivery?.recipient?.name ??
                                              "")
                                        : (d?.person ?? ""),
                                );
                                setMessage(
                                    reminderText(
                                        d,
                                        isAccount
                                            ? (accountDelivery?.recipient
                                                  ?.name ?? "")
                                            : (d?.person ?? ""),
                                        tone,
                                    ),
                                );
                            }}
                        >
                            <option value="">
                                {isAccount
                                    ? "Choose an accepted shared debt"
                                    : "General reminder"}
                            </option>
                            {(isAccount
                                ? (accountDelivery?.debts ?? [])
                                : state.debts
                            )
                                .filter(
                                    (d) =>
                                        debtOutstanding(d) > 0 &&
                                        !d.archived &&
                                        (isAccount || !d.shared),
                                )
                                .map((d) => (
                                    <option value={d.id} key={d.id}>
                                        {isAccount ? d.description : d.person} ·{" "}
                                        {money(debtOutstanding(d))}
                                    </option>
                                ))}
                        </select>
                    </Field>
                    <Field label="Person">
                        <input
                            className="field"
                            value={person}
                            readOnly={isAccount || Boolean(debt)}
                            onChange={(e) => {
                                setPerson(e.target.value);
                                setMessage(
                                    reminderText(
                                        undefined,
                                        e.target.value,
                                        tone,
                                    ),
                                );
                            }}
                            required
                            maxLength={80}
                        />
                    </Field>
                </div>
                <span className="field-label">Choose your tone</span>
                <div className="tabs">
                    {["polite", "casual", "humorous"].map((t) => (
                        <button
                            className={t === tone ? "active" : ""}
                            key={t}
                            type="button"
                            onClick={() => {
                                setTone(t);
                                setMessage(reminderText(debt, person, t));
                                setCopied(false);
                            }}
                        >
                            {t === "polite"
                                ? "😊 Polite"
                                : t === "casual"
                                  ? "👋 Casual"
                                  : "😄 Lighthearted"}
                        </button>
                    ))}
                </div>
                <Field label="Your message">
                    <textarea
                        className="field reminder-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        rows={5}
                        required
                        maxLength={2000}
                    />
                </Field>
                <button
                    className="text-button"
                    type="button"
                    onClick={async () => {
                        try {
                            await navigator.clipboard.writeText(message);
                            setCopied(true);
                        } catch {
                            setError(
                                "Select and copy the message manually. Clipboard access is unavailable.",
                            );
                        }
                    }}
                >
                    <Icon name={copied ? "check" : "copy"} size={16} />
                    {copied ? "Copied — ready to share" : "Copy message"}
                </button>
                {isAccount ? (
                    <>
                        <Field label="Delivery timing">
                            <select
                                className="field"
                                value={timing}
                                onChange={(e) => setTiming(e.target.value)}
                                disabled={busy}
                            >
                                <option value="now">Send Now</option>
                                <option value="later">
                                    Schedule for Later
                                </option>
                            </select>
                        </Field>
                        {timing === "later" && (
                            <>
                                <Field label="Delivery date and time">
                                    <input
                                        className="field"
                                        name="scheduled_local"
                                        type="datetime-local"
                                        defaultValue={
                                            nextTime.date + "T" + nextTime.time
                                        }
                                        required
                                        disabled={busy}
                                    />
                                </Field>
                                <Field
                                    label="Time zone"
                                    hint="Use an IANA time zone, for example Asia/Manila or America/New_York."
                                >
                                    <input
                                        className="field"
                                        value={timezone}
                                        onChange={(e) =>
                                            setTimezone(e.target.value)
                                        }
                                        required
                                        disabled={busy}
                                    />
                                </Field>
                            </>
                        )}
                    </>
                ) : (
                    <Field label="Remind me on">
                        <input
                            className="field"
                            name="date"
                            type="date"
                            min={today()}
                            defaultValue={shiftDate(today(), 1)}
                            required
                        />
                    </Field>
                )}
                <div className="info-note">
                    <Icon name="info" size={16} />
                    <span>
                        {isAccount
                            ? "Send now or let UtangPH deliver automatically at the scheduled time, even when your app is closed. The recipient receives an in-app notification and enabled mobile push alerts. Reminders for the same debt are spaced at least an hour apart."
                            : "This is a private follow-up in your workspace. Copy and send the message yourself; it does not notify a registered account."}
                    </span>
                </div>
                <ErrorNotice error={error} />
                <Actions
                    onClose={onClose}
                    label={
                        busy
                            ? "Saving…"
                            : isAccount && timing === "now"
                              ? "Send Now"
                              : "Schedule reminder"
                    }
                    disabled={
                        busy ||
                        (isAccount &&
                            (!accountDelivery?.verified ||
                                !accountDelivery.recipient ||
                                !accountDelivery.debts.some(
                                    (item) => item.id === id,
                                )))
                    }
                />
            </form>
        </>
    );
}

export function DebtDetail({
    state,
    debt,
    onSave,
    onClose,
    onEdit,
    onPay,
    onRemind,
    readOnly = false,
}: WorkflowProps & {
    debt: Debt;
    readOnly?: boolean;
    onEdit: (d: Debt) => void;
    onPay: (d: Debt) => void;
    onRemind: (d: Debt) => void;
}) {
    const [error, setError] = useState(""),
        [confirm, setConfirm] = useState<{ type: string; id?: string } | null>(
            null,
        );
    useEffect(() => {
        setConfirm(null);
    }, [debt]);
    function act() {
        try {
            if (!confirm || readOnly) return;
            const next =
                confirm.type === "cancel"
                    ? cancelDebt(state, debt.id)
                    : confirm.type === "archive"
                      ? archiveDebt(state, debt.id)
                      : confirm.type === "confirm"
                        ? confirmPayment(state, debt.id, confirm.id!)
                        : disputePayment(state, debt.id, confirm.id!);
            onSave(
                next,
                confirm.type === "confirm"
                    ? "Payment self-confirmed. Balances updated."
                    : "Record updated. History preserved.",
            );
        } catch (f) {
            setError((f as Error).message);
        }
    }
    return (
        <>
            <Heading
                icon={debt.direction === "lent" ? "down" : "up"}
                title={debt.person}
                description={debt.description}
            />
            <div className={`badge ${debtStatus(debt)}`}>
                {
                    {
                        paid: "Fully paid",
                        partial: "Partially paid",
                        unpaid: "Unpaid",
                        pending: "Awaiting review",
                        overdue: "Overdue",
                        disputed: "Disputed",
                        cancelled: "Cancelled",
                    }[debtStatus(debt)]
                }
            </div>
            <div className="detail-grid">
                <div>
                    <span>Original amount</span>
                    <strong>{money(debt.amount)}</strong>
                </div>
                <div>
                    <span>Remaining balance</span>
                    <strong
                        className={
                            debt.direction === "lent"
                                ? "text-positive"
                                : "text-negative"
                        }
                    >
                        {money(debtOutstanding(debt))}
                    </strong>
                </div>
                <div>
                    <span>Transaction date</span>
                    <b>{formatDate(debt.date)}</b>
                </div>
                <div>
                    <span>Due date</span>
                    <b>{formatDate(debt.dueDate)}</b>
                </div>
            </div>
            <p className="info-note">
                <Icon name="lock" size={16} /> Private tracker record ·{" "}
                {debt.direction === "lent"
                    ? "Money you lent"
                    : "Money you borrowed"}{" "}
                · Self-maintained, not mutually verified
            </p>
            {debt.notes && (
                <div className="detail-notes">
                    <h3>Notes</h3>
                    <p>{debt.notes}</p>
                </div>
            )}
            {debt.attachment && (
                <a
                    className="button secondary"
                    href={debt.attachment.data}
                    download={debt.attachment.name}
                >
                    <Icon name="download" size={16} />
                    {debt.attachment.name}
                </a>
            )}
            <div className="form-actions">
                {!readOnly && debtOutstanding(debt) > 0 && (
                    <>
                        <button
                            className="button primary"
                            onClick={() => onPay(debt)}
                        >
                            Record payment
                        </button>
                        <button
                            className="button secondary"
                            onClick={() => onRemind(debt)}
                        >
                            <Icon name="bell" size={16} />
                            Remind
                        </button>
                    </>
                )}
                {!readOnly && debt.status !== "cancelled" && (
                    <button
                        className="button secondary"
                        onClick={() => onEdit(debt)}
                    >
                        <Icon name="edit" size={16} />
                        Edit
                    </button>
                )}
            </div>
            <div className="form-section">
                <h3>Payment history</h3>
                {debt.payments.length ? (
                    debt.payments.map((p) => (
                        <div className="payment-history-item" key={p.id}>
                            <div>
                                <strong>{money(p.amount)}</strong>
                                <span
                                    className={`badge ${p.status === "confirmed" ? "paid" : p.status === "submitted" ? "pending" : "disputed"}`}
                                >
                                    {p.status === "confirmed"
                                        ? "Self-recorded"
                                        : p.status === "submitted"
                                          ? "Pending review"
                                          : "Disputed"}
                                </span>
                            </div>
                            <p>
                                {p.method} · {formatDate(p.date)} · Recorded by{" "}
                                {p.recordedBy || "you"}
                            </p>
                            {p.reference && (
                                <small>Reference: {p.reference}</small>
                            )}
                            {p.attachment && (
                                <a
                                    href={p.attachment.data}
                                    download={p.attachment.name}
                                >
                                    Download evidence
                                </a>
                            )}
                            {!readOnly && p.status === "submitted" && (
                                <div className="form-actions">
                                    <button
                                        className="button secondary"
                                        onClick={() =>
                                            setConfirm({
                                                type: "confirm",
                                                id: p.id,
                                            })
                                        }
                                    >
                                        Confirm receipt in tracker
                                    </button>
                                    <button
                                        className="text-button danger"
                                        onClick={() =>
                                            setConfirm({
                                                type: "dispute",
                                                id: p.id,
                                            })
                                        }
                                    >
                                        Dispute
                                    </button>
                                </div>
                            )}
                        </div>
                    ))
                ) : (
                    <p className="empty-copy">
                        No payments yet. Your repayment history will appear
                        here.
                    </p>
                )}
            </div>
            {debt.history?.length && (
                <div className="form-section">
                    <h3>Record history</h3>
                    {debt.history.map((h, i) => (
                        <p className="field-hint" key={i}>
                            {formatDate(h.date)} · {h.message}
                        </p>
                    ))}
                </div>
            )}
            {confirm ? (
                <div className="notice">
                    <p>
                        {confirm.type === "cancel"
                            ? "Cancel this utang? The remaining balance will leave your totals. Payment history is preserved."
                            : confirm.type === "archive"
                              ? "Archive this record? The history stays available through the archive filter."
                              : confirm.type === "confirm"
                                ? "Have you checked that this payment was received? This self-confirmation will reduce the outstanding balance."
                                : "Mark this submitted payment as disputed? It will not reduce the balance."}
                    </p>
                    <div className="form-actions">
                        <button
                            className="button secondary"
                            onClick={() => setConfirm(null)}
                        >
                            Keep as is
                        </button>
                        <button className="button primary" onClick={act}>
                            Confirm{" "}
                            {confirm.type === "confirm"
                                ? "receipt"
                                : confirm.type}
                        </button>
                    </div>
                </div>
            ) : (
                <div className="detail-bottom">
                    {debtOutstanding(debt) > 0 && (
                        <button
                            className="text-button danger"
                            onClick={() => setConfirm({ type: "cancel" })}
                        >
                            Cancel utang
                        </button>
                    )}
                    {!readOnly &&
                        debtOutstanding(debt) === 0 &&
                        !debt.archived && (
                            <button
                                className="text-button"
                                onClick={() => setConfirm({ type: "archive" })}
                            >
                                <Icon name="archive" size={15} />
                                Archive record
                            </button>
                        )}
                    <button className="button secondary" onClick={onClose}>
                        Close
                    </button>
                </div>
            )}
            <ErrorNotice error={error} />
        </>
    );
}
