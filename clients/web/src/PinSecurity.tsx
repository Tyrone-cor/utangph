import { useState } from "react";
import type { FormEvent } from "react";
import { describeError, pinDigits, pinError } from "@untangph/auth";
import { useAuth } from "@untangph/auth/react";
import { Logo } from "./Icons";

export function PinField({
    label,
    value,
    onChange,
    autoFocus = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    autoFocus?: boolean;
}) {
    return (
        <label className="access-field pin-field">
            <span>{label}</span>
            <input
                className="field"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                autoComplete="off"
                autoFocus={autoFocus}
                value={value}
                onChange={(event) => onChange(pinDigits(event.target.value))}
            />
            <span className="pin-progress" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                    <i key={i} className={i < value.length ? "filled" : ""} />
                ))}
            </span>
        </label>
    );
}

export function PinForm({
    mode,
    onDone,
}: {
    mode: "setup" | "verify" | "change";
    onDone?: () => void;
}) {
    const { session } = useAuth();
    const [stage, setStage] = useState(mode === "change" ? "current" : "new");
    const [current, setCurrent] = useState("");
    const [pin, setPin] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const invalid =
            stage === "current"
                ? pinError(current)
                : pinError(pin, mode === "verify" ? undefined : confirmation);
        if (invalid) {
            setError(invalid);
            return;
        }
        setBusy(true);
        setError("");
        try {
            if (stage === "current") {
                await session.verifyPin(current);
                setStage("new");
            } else {
                if (mode === "verify") await session.verifyPin(pin);
                else if (mode === "setup")
                    await session.setupPin({
                        pin,
                        pin_confirmation: confirmation,
                    });
                else
                    await session.changePin({
                        current_pin: current,
                        pin,
                        pin_confirmation: confirmation,
                    });
                setCurrent("");
                setPin("");
                setConfirmation("");
                onDone?.();
            }
        } catch (failure) {
            setError(describeError(failure));
            if (stage === "current") setCurrent("");
            setPin("");
            setConfirmation("");
        } finally {
            setBusy(false);
        }
    }
    return (
        <form onSubmit={(event) => void submit(event)} className="pin-form">
            {error && (
                <p className="notice error" role="alert">
                    {error}
                </p>
            )}
            <fieldset disabled={busy}>
                {stage === "current" ? (
                    <PinField
                        label="Current PIN"
                        value={current}
                        onChange={setCurrent}
                        autoFocus
                    />
                ) : (
                    <>
                        <PinField
                            label={
                                mode === "verify"
                                    ? "Your 6-digit PIN"
                                    : "New 6-digit PIN"
                            }
                            value={pin}
                            onChange={setPin}
                            autoFocus
                        />
                        {mode !== "verify" && (
                            <PinField
                                label="Confirm new PIN"
                                value={confirmation}
                                onChange={setConfirmation}
                            />
                        )}
                    </>
                )}
                <button type="submit" className="button primary">
                    {busy
                        ? "Please wait…"
                        : stage === "current"
                          ? "Verify current PIN"
                          : mode === "verify"
                            ? "Unlock"
                            : mode === "setup"
                              ? "Create PIN"
                              : "Save new PIN"}
                </button>
            </fieldset>
        </form>
    );
}

export function PinGate() {
    const { pinStatus, session } = useAuth();
    const setup = pinStatus === "setup";
    return (
        <main className="pin-gate">
            <section className="panel pin-card">
                <Logo />
                <p className="eyebrow">YOUR SPACE, SECURED</p>
                <h1>{setup ? "Create your security PIN" : "Welcome back"}</h1>
                <p>
                    {setup
                        ? "Choose a 6-digit PIN to keep your records private. You’ll use it each time you open UtangPH."
                        : "Enter your 6-digit PIN to unlock your records."}
                </p>
                <PinForm key={pinStatus} mode={setup ? "setup" : "verify"} />
                <button
                    type="button"
                    className="text-button"
                    onClick={() => void session.logout()}
                >
                    Sign out
                </button>
            </section>
        </main>
    );
}

export function ChangePinSettings() {
    const [editing, setEditing] = useState(false);
    const [message, setMessage] = useState("");
    return (
        <section className="panel pin-settings">
            <h2>Security PIN</h2>
            <p>
                Protect your records with a 6-digit PIN. Changing it locks your
                other open devices.
            </p>
            {message && (
                <p className="notice" role="status">
                    {message}
                </p>
            )}
            {editing ? (
                <>
                    <PinForm
                        mode="change"
                        onDone={() => {
                            setEditing(false);
                            setMessage(
                                "Your PIN has been changed successfully.",
                            );
                        }}
                    />
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => setEditing(false)}
                    >
                        Cancel
                    </button>
                </>
            ) : (
                <button
                    type="button"
                    className="button secondary"
                    onClick={() => {
                        setMessage("");
                        setEditing(true);
                    }}
                >
                    Change PIN
                </button>
            )}
        </section>
    );
}
