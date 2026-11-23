import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import * as Crypto from "expo-crypto";
import type { AppLink } from "./links";
import { Button, Field, Notice, Touch as Pressable, colors, s } from "./ui";
import { Icon, WalletLogo } from "./Icons";
import { radius, space } from "./theme";
import { KeyboardScrollView } from "./KeyboardScrollView";
import { PinField } from "./PinSecurity";
import { pinError } from "@untangph/auth";

export function Brand({
    compact = false,
    markOnly = false,
}: {
    compact?: boolean;
    markOnly?: boolean;
}) {
    return (
        <View
            accessible
            accessibilityLabel="UtangPH"
            style={[s.row, { gap: 9, flexShrink: 1 }]}
        >
            <WalletLogo size={compact ? 30 : 40} />
            {!markOnly && (
                <Text style={[a.brand, compact && { fontSize: 20 }]}>
                    Utang<Text style={{ color: colors.teal }}>PH</Text>
                </Text>
            )}
        </View>
    );
}

export function AuthScreen({
    reset,
    clearReset,
}: {
    reset?: Extract<AppLink, { type: "reset" }>;
    clearReset: () => void;
}) {
    const { session, message } = useAuth();
    const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
        reset ? "reset" : "login",
    );
    const [name, setName] = useState("");
    const [email, setEmail] = useState(reset?.email ?? "");
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [pinStep, setPinStep] = useState(false);
    const [pin, setPin] = useState("");
    const [pinConfirmation, setPinConfirmation] = useState("");
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const active = useRef(false);
    const registration = useRef<{ body: string; key: string } | null>(null);
    useEffect(() => {
        if (reset) {
            setMode("reset");
            setEmail(reset.email);
            setPassword("");
            setConfirmation("");
            setError("");
        }
    }, [reset]);
    function change(next: typeof mode) {
        setMode(next);
        setPassword("");
        setConfirmation("");
        setPinStep(false);
        setPin("");
        setPinConfirmation("");
        setVisible(false);
        setError("");
        setNotice("");
        if (reset) clearReset();
    }
    async function submit() {
        if (active.current) return;
        const address = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
            setError("Enter a valid email address.");
            return;
        }
        if (mode !== "forgot" && !password) {
            setError("Enter your password.");
            return;
        }
        if ((mode === "register" || mode === "reset") && password.length < 8) {
            setError("Use a password with at least 8 characters.");
            return;
        }
        if (mode === "register" && !name.trim()) {
            setError("Enter your name.");
            return;
        }
        if (mode === "reset" && password !== confirmation) {
            setError("Your passwords do not match.");
            return;
        }
        if (mode === "register" && !pinStep) {
            setPinStep(true);
            setError("");
            return;
        }
        if (mode === "register") {
            const invalid = pinError(pin, pinConfirmation);
            if (invalid) {
                setError(invalid);
                return;
            }
        }
        active.current = true;
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (mode === "forgot") {
                const result = await session.api.auth.forgotPassword(address);
                setNotice(
                    `${result.message} Follow the link in your email, then return here to sign in.`,
                );
            } else if (mode === "reset" && reset) {
                const result = await session.api.auth.resetPassword({
                    email: address,
                    token: reset.token,
                    password,
                    password_confirmation: confirmation,
                });
                change("login");
                setNotice(result.message);
            } else if (mode === "register") {
                const input = {
                    name: name.trim(),
                    email: address,
                    password,
                    pin,
                    pin_confirmation: pinConfirmation,
                    device_name: `${Platform.OS}-app`,
                };
                const body = JSON.stringify(input);
                if (registration.current?.body !== body)
                    registration.current = { body, key: Crypto.randomUUID() };
                await session.register(input, registration.current.key);
                registration.current = null;
                setPin("");
                setPinConfirmation("");
            } else
                await session.login({
                    email: address,
                    password,
                    device_name: `${Platform.OS}-app`,
                });
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            active.current = false;
            setBusy(false);
        }
    }
    const title =
        mode === "register"
            ? "Good friends.\nClear balances."
            : mode === "forgot"
              ? "Let’s get you\nback in."
              : mode === "reset"
                ? "A fresh start,\njust for you."
                : "Your money.\nA little clearer.";
    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
            <KeyboardScrollView contentContainerStyle={a.page}>
                <Brand />
                <View style={a.intro}>
                    <Text style={s.eyebrow}>
                        {mode === "register"
                            ? "WELCOME TO YOUR CIRCLE"
                            : mode === "forgot" || mode === "reset"
                              ? "ACCOUNT RECOVERY"
                              : "SHARE LIFE. STAY BALANCED."}
                    </Text>
                    <Text accessibilityRole="header" style={a.title}>
                        {title}
                    </Text>
                    <Text style={s.body}>
                        {mode === "register"
                            ? "Keep track of what you share, and keep the good connections."
                            : mode === "forgot"
                              ? "We’ll send you a link to reset your password."
                              : mode === "reset"
                                ? "Choose a new password for your account."
                                : "Keep track of utang, split bills, and settle up with confidence."}
                    </Text>
                </View>
                <View style={a.form}>
                    <Text style={s.h2}>
                        {mode === "login"
                            ? "Sign in to your account"
                            : mode === "register"
                              ? pinStep
                                  ? "Secure your account"
                                  : "Create your account"
                              : mode === "forgot"
                                ? "Reset your password"
                                : "Set a new password"}
                    </Text>
                    <Notice>{message}</Notice>
                    <Notice error>{error}</Notice>
                    <Notice>{notice}</Notice>
                    {mode === "register" && (
                        <View style={{ gap: space.sm }}>
                            <View style={{ flexDirection: "row", gap: 6 }}>
                                <View
                                    style={[
                                        a.step,
                                        { backgroundColor: colors.teal },
                                    ]}
                                />
                                <View
                                    style={[
                                        a.step,
                                        pinStep && {
                                            backgroundColor: colors.teal,
                                        },
                                    ]}
                                />
                            </View>
                            <Text style={s.caption}>
                                Step{" "}
                                {pinStep
                                    ? "2 of 2 · Secure your account"
                                    : "1 of 2 · Your account"}
                            </Text>
                        </View>
                    )}
                    {!(mode === "register" && pinStep) && (
                        <>
                            {mode === "register" && (
                                <Field
                                    label="Your name"
                                    icon="user"
                                    value={name}
                                    onChangeText={setName}
                                    placeholder="Juan Dela Cruz"
                                    textContentType="name"
                                    autoComplete="name"
                                    maxLength={255}
                                    editable={!busy}
                                />
                            )}
                            <Field
                                label="Email address"
                                icon="mail"
                                value={email}
                                onChangeText={setEmail}
                                placeholder="you@example.com"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="email"
                                textContentType="emailAddress"
                                maxLength={255}
                                editable={!busy && mode !== "reset"}
                            />
                            {mode !== "forgot" && (
                                <>
                                    <Field
                                        label={
                                            mode === "reset"
                                                ? "New password"
                                                : "Password"
                                        }
                                        value={password}
                                        icon="lock"
                                        trailing={
                                            <Pressable
                                                accessibilityRole="button"
                                                accessibilityLabel={
                                                    visible
                                                        ? "Hide password"
                                                        : "Show password"
                                                }
                                                accessibilityState={{
                                                    disabled: busy,
                                                }}
                                                disabled={busy}
                                                onPress={() =>
                                                    setVisible(!visible)
                                                }
                                                style={{
                                                    width: 44,
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                }}
                                            >
                                                <Icon
                                                    name={
                                                        visible
                                                            ? "eyeOff"
                                                            : "eye"
                                                    }
                                                    size={20}
                                                    color={colors.muted}
                                                />
                                            </Pressable>
                                        }
                                        onChangeText={setPassword}
                                        placeholder={
                                            mode === "register" ||
                                            mode === "reset"
                                                ? "At least 8 characters"
                                                : "Your password"
                                        }
                                        secureTextEntry={!visible}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        autoComplete={
                                            mode === "login"
                                                ? "current-password"
                                                : "new-password"
                                        }
                                        textContentType={
                                            mode === "login"
                                                ? "password"
                                                : "newPassword"
                                        }
                                        editable={!busy}
                                        onSubmitEditing={() => void submit()}
                                        returnKeyType="go"
                                    />
                                    <View style={{ alignItems: "flex-end" }}>
                                        {mode === "login" && (
                                            <Pressable
                                                accessibilityRole="button"
                                                disabled={busy}
                                                onPress={() => change("forgot")}
                                                style={s.textButton}
                                            >
                                                <Text style={s.link}>
                                                    Forgot password?
                                                </Text>
                                            </Pressable>
                                        )}
                                    </View>
                                </>
                            )}
                            {mode === "reset" && (
                                <Field
                                    label="Confirm new password"
                                    value={confirmation}
                                    onChangeText={setConfirmation}
                                    secureTextEntry={!visible}
                                    autoCapitalize="none"
                                    autoComplete="new-password"
                                    editable={!busy}
                                />
                            )}
                        </>
                    )}
                    {mode === "register" && pinStep && (
                        <>
                            <Text style={s.body}>
                                Create a 6-digit PIN. You’ll enter it whenever
                                you open UtangPH.
                            </Text>
                            <PinField
                                label="Create your 6-digit PIN"
                                value={pin}
                                onChange={setPin}
                                disabled={busy}
                                autoFocus
                            />
                            <PinField
                                label="Confirm your PIN"
                                value={pinConfirmation}
                                onChange={setPinConfirmation}
                                disabled={busy}
                            />
                            <Button
                                title="Back to account details"
                                secondary
                                disabled={busy}
                                onPress={() => {
                                    setPinStep(false);
                                    setPin("");
                                    setPinConfirmation("");
                                }}
                            />
                        </>
                    )}
                    <Button
                        title={
                            mode === "register"
                                ? pinStep
                                    ? "Create your account  →"
                                    : "Continue to PIN setup"
                                : mode === "forgot"
                                  ? "Send reset link  →"
                                  : mode === "reset"
                                    ? "Save new password  →"
                                    : "Sign in  →"
                        }
                        busy={busy}
                        onPress={() => void submit()}
                    />
                    <Button
                        title={
                            mode === "login"
                                ? "New here? Create an account"
                                : "Back to sign in"
                        }
                        secondary
                        disabled={busy}
                        onPress={() =>
                            change(mode === "login" ? "register" : "login")
                        }
                    />
                </View>
                <View style={a.footer}>
                    <View style={[s.row, { justifyContent: "center", gap: 6 }]}>
                        <Icon name="shield" size={15} color={colors.muted} />
                        <Text style={s.caption}>
                            Your records. Your private space.
                        </Text>
                    </View>
                    <Text style={[s.caption, { textAlign: "center" }]}>
                        Made for the way we share.
                    </Text>
                </View>
            </KeyboardScrollView>
        </SafeAreaView>
    );
}

const a = StyleSheet.create({
    page: {
        padding: space.xl,
        paddingTop: space.xxl,
        paddingBottom: 35,
        gap: space.xxl,
        maxWidth: 480,
        width: "100%",
        alignSelf: "center",
        flexGrow: 1,
    },
    mark: {
        width: 37,
        height: 37,
        borderRadius: 13,
        backgroundColor: colors.teal,
        alignItems: "center",
        justifyContent: "center",
    },
    brand: {
        color: colors.teal,
        fontSize: 25,
        fontWeight: "700",
        letterSpacing: -0.8,
    },
    intro: { gap: space.md, marginTop: space.xxl, marginBottom: space.xs },
    title: {
        fontSize: 36,
        fontWeight: "700",
        letterSpacing: -1.3,
        color: colors.ink,
        lineHeight: 43,
    },
    form: {
        gap: space.lg,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.xl,
        padding: space.xl,
    },
    step: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.line },
    footer: { marginTop: "auto", paddingTop: space.sm, gap: space.sm },
});
