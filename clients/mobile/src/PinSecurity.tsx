import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@untangph/auth/react";
import { describeError, pinDigits, pinError } from "@untangph/auth";
import { Brand } from "./AuthScreen";
import { Button, Card, Field, Heading, Notice, colors, s } from "./ui";
import { KeyboardScrollView } from "./KeyboardScrollView";
import { Icon } from "./Icons";
import { space } from "./theme";

export function PinField({
    label,
    value,
    onChange,
    disabled = false,
    autoFocus = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    autoFocus?: boolean;
}) {
    return (
        <View style={{ gap: 10 }}>
            <Field
                label={label}
                value={value}
                onChangeText={(text) => onChange(pinDigits(text))}
                keyboardType="number-pad"
                secureTextEntry
                autoComplete="off"
                importantForAutofill="no"
                autoCorrect={false}
                autoCapitalize="none"
                maxLength={6}
                editable={!disabled}
                autoFocus={autoFocus}
                style={[
                    s.input,
                    { textAlign: "center", letterSpacing: 12, fontSize: 24 },
                ]}
            />
            <View
                style={{
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 12,
                }}
                accessible={false}
            >
                {Array.from({ length: 6 }, (_, i) => (
                    <View
                        key={i}
                        style={{
                            width: 9,
                            height: 9,
                            borderRadius: 5,
                            backgroundColor:
                                i < value.length ? colors.teal : colors.line,
                        }}
                    />
                ))}
            </View>
        </View>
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
    async function submit() {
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
        <View style={s.stack}>
            <Notice error>{error}</Notice>
            {stage === "current" ? (
                <PinField
                    label="Current PIN"
                    value={current}
                    onChange={setCurrent}
                    disabled={busy}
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
                        disabled={busy}
                        autoFocus
                    />
                    {mode !== "verify" && (
                        <PinField
                            label="Confirm new PIN"
                            value={confirmation}
                            onChange={setConfirmation}
                            disabled={busy}
                        />
                    )}
                </>
            )}
            <Button
                title={
                    stage === "current"
                        ? "Verify current PIN"
                        : mode === "verify"
                          ? "Unlock"
                          : mode === "setup"
                            ? "Create PIN"
                            : "Save new PIN"
                }
                busy={busy}
                onPress={() => void submit()}
            />
        </View>
    );
}

export function PinGate() {
    const { pinStatus, session } = useAuth();
    const setup = pinStatus === "setup";
    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
            <KeyboardScrollView
                contentContainerStyle={{
                    flexGrow: 1,
                    padding: space.xxl,
                    justifyContent: "center",
                    gap: 24,
                    width: "100%",
                    maxWidth: 460,
                    alignSelf: "center",
                }}
            >
                <Brand />
                <Text style={s.eyebrow}>YOUR SPACE, SECURED</Text>
                <Heading
                    title={setup ? "Create your security PIN" : "Welcome back"}
                    subtitle={
                        setup
                            ? "Choose a 6-digit PIN to keep your records private. You’ll use it each time you open UtangPH."
                            : "Enter your 6-digit PIN to unlock your records."
                    }
                />
                <Card>
                    <PinForm
                        key={pinStatus}
                        mode={setup ? "setup" : "verify"}
                    />
                </Card>
                <Button
                    title="Sign out"
                    secondary
                    onPress={() => void session.logout()}
                />
            </KeyboardScrollView>
        </SafeAreaView>
    );
}

export function ChangePinSettings() {
    const [editing, setEditing] = useState(false);
    const [message, setMessage] = useState("");
    return (
        <Card>
            <Heading
                title="Security PIN"
                subtitle="Changing your PIN locks your other open devices."
            />
            <Notice>{message}</Notice>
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
                    <Button
                        title="Cancel"
                        secondary
                        onPress={() => setEditing(false)}
                    />
                </>
            ) : (
                <Button
                    title="Change PIN"
                    secondary
                    onPress={() => {
                        setMessage("");
                        setEditing(true);
                    }}
                />
            )}
        </Card>
    );
}
