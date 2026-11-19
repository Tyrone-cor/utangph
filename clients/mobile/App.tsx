import { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    AppState,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import type { TextInputProps } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Crypto from "expo-crypto";
import { AuthProvider, useAuth } from "@untangph/auth/react";
import { describeError } from "@untangph/auth";
import { session } from "./src/session";
import { SharedLedger, disableNativePush } from "./src/SharedLedger";
import { Avatar, AvatarProvider } from "./src/Avatar";

type Mode = "login" | "register" | "forgot";

function Button({
    title,
    onPress,
    secondary = false,
    disabled = false,
}: {
    title: string;
    onPress: () => void;
    secondary?: boolean;
    disabled?: boolean;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                secondary && styles.secondaryButton,
                (disabled || pressed) && styles.dimmed,
            ]}
        >
            <Text
                style={[styles.buttonText, secondary && styles.secondaryText]}
            >
                {title}
            </Text>
            <Text
                style={[styles.buttonArrow, secondary && styles.secondaryText]}
                accessibilityElementsHidden
            >
                →
            </Text>
        </Pressable>
    );
}

function Field({ label, ...props }: TextInputProps & { label: string }) {
    return (
        <View style={styles.fieldGroup}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                accessibilityLabel={label}
                placeholderTextColor="#92998f"
                style={styles.input}
                {...props}
            />
        </View>
    );
}

function Screens() {
    const { status, user, message, expiresAt } = useAuth();
    const [mode, setMode] = useState<Mode>("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const registration = useRef<{ body: string; key: string } | null>(null);

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (next) => {
            if (
                next === "active" &&
                session.getSnapshot().status === "authenticated"
            ) {
                void session.refresh().catch(() => {
                    /* Account refresh remains available when connectivity returns. */
                });
            }
        });
        return () => subscription.remove();
    }, []);

    useEffect(() => {
        if (status === "authenticated") setPassword("");
    }, [status]);

    function changeMode(next: Mode) {
        setMode(next);
        setError("");
        setNotice("");
        setPassword("");
        setShowPassword(false);
    }

    async function submit() {
        const address = email.trim().toLowerCase();
        if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
            setError("Enter a valid email address.");
            return;
        }
        if (mode !== "forgot" && !password) {
            setError("Enter your password.");
            return;
        }
        if (mode === "register" && (!name.trim() || password.length < 8)) {
            setError(
                "Enter your name and a password of at least 8 characters.",
            );
            return;
        }
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (mode === "forgot") {
                const response = await session.api.auth.forgotPassword(address);
                setNotice(
                    response.message +
                        " Open the link to choose a new password, then return here to sign in.",
                );
            } else if (mode === "login") {
                await session.login({
                    email: address,
                    password,
                    device_name: `${Platform.OS}-app`,
                });
            } else {
                const input = {
                    name: name.trim(),
                    email: address,
                    password,
                    device_name: `${Platform.OS}-app`,
                };
                const body = JSON.stringify(input);
                if (registration.current?.body !== body)
                    registration.current = { body, key: Crypto.randomUUID() };
                await session.register(input, registration.current.key);
                registration.current = null;
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }

    async function accountAction(action: "refresh" | "verify" | "logout") {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (action === "refresh") {
                await session.refresh();
                setNotice("Your account is up to date.");
            }
            if (action === "verify") {
                await session.sendVerification();
                setNotice(
                    "Verification email sent. Check your inbox, then refresh your account.",
                );
            }
            if (action === "logout") {
                if (user) await disableNativePush(user.id);
                await session.logout();
                setMode("login");
                setPassword("");
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <SafeAreaView style={styles.safe}>
            <StatusBar style="dark" />
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.page}
                    keyboardShouldPersistTaps="handled"
                    automaticallyAdjustKeyboardInsets
                >
                    <View style={styles.header}>
                        <View style={styles.mark}>
                            <Text style={styles.markText}>∪</Text>
                        </View>
                        <Text style={styles.brand}>
                            Untang<Text style={styles.green}>PH</Text>
                        </Text>
                    </View>
                    {status === "loading" ? (
                        <View style={styles.loading}>
                            <ActivityIndicator color="#164f44" size="large" />
                            <Text style={styles.subtitle}>
                                Getting your space ready…
                            </Text>
                        </View>
                    ) : (
                        <>
                            <View style={styles.intro}>
                                <Text style={styles.eyebrow}>
                                    {user
                                        ? "YOUR ACCOUNT"
                                        : mode === "register"
                                          ? "WELCOME TO UNTANGPH"
                                          : mode === "forgot"
                                            ? "ACCOUNT RECOVERY"
                                            : "YOUR SPACE, CONNECTED"}
                                </Text>
                                <Text
                                    accessibilityRole="header"
                                    style={styles.title}
                                >
                                    {user
                                        ? `Welcome, ${(user.public_display_name || user.name).split(" ")[0]}.`
                                        : mode === "register"
                                          ? "Make yourself\nat home."
                                          : mode === "forgot"
                                            ? "Let’s get you\nback in."
                                            : "Good to have\nyou back."}
                                </Text>
                                <Text style={styles.subtitle}>
                                    {user
                                        ? "A little space to keep everything connected."
                                        : mode === "register"
                                          ? "One account. At your desk, or on the move."
                                          : mode === "forgot"
                                            ? "We’ll send you a link to reset your password."
                                            : "Sign in to pick up where you left off."}
                                </Text>
                            </View>
                            {message && (
                                <Text
                                    accessibilityRole="alert"
                                    style={styles.notice}
                                >
                                    {message}
                                </Text>
                            )}
                            {error ? (
                                <Text
                                    accessibilityRole="alert"
                                    style={[styles.notice, styles.error]}
                                >
                                    {error}
                                </Text>
                            ) : null}
                            {notice ? (
                                <Text
                                    accessibilityRole="alert"
                                    style={styles.notice}
                                >
                                    {notice}
                                </Text>
                            ) : null}
                            {user ? (
                                <View style={styles.card}>
                                    <View style={styles.profile}>
                                        <Avatar
                                            name={
                                                user.public_display_name ||
                                                user.name
                                            }
                                            src={user.public_avatar}
                                            accountId={user.id}
                                            large
                                        />
                                        <Text style={styles.profileName}>
                                            {user.public_display_name ||
                                                user.name}
                                        </Text>
                                        <Text style={styles.profileEmail}>
                                            {user.email}
                                        </Text>
                                    </View>
                                    <View style={styles.detail}>
                                        <Text style={styles.eyebrow}>
                                            EMAIL STATUS
                                        </Text>
                                        <Text style={styles.detailValue}>
                                            {user.email_verified_at
                                                ? "Verified"
                                                : "Verification pending"}
                                        </Text>
                                    </View>
                                    <View style={styles.detail}>
                                        <Text style={styles.eyebrow}>
                                            MEMBER SINCE
                                        </Text>
                                        <Text style={styles.detailValue}>
                                            {user.created_at
                                                ? new Date(
                                                      user.created_at,
                                                  ).toLocaleDateString()
                                                : "—"}
                                        </Text>
                                    </View>
                                    <SharedLedger key={user.id} />
                                    <View style={styles.actions}>
                                        <Button
                                            title={
                                                busy
                                                    ? "Please wait…"
                                                    : "Refresh account"
                                            }
                                            disabled={busy}
                                            onPress={() =>
                                                void accountAction("refresh")
                                            }
                                        />
                                        {!user.email_verified_at && (
                                            <Button
                                                title="Resend verification email"
                                                disabled={busy}
                                                secondary
                                                onPress={() =>
                                                    void accountAction("verify")
                                                }
                                            />
                                        )}
                                        <Button
                                            title="Sign out"
                                            secondary
                                            disabled={busy}
                                            onPress={() =>
                                                void accountAction("logout")
                                            }
                                        />
                                    </View>
                                    <Text style={styles.small}>
                                        {expiresAt
                                            ? `Session ends ${new Date(expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
                                            : "You’re signed in."}
                                    </Text>
                                </View>
                            ) : (
                                <View style={styles.form}>
                                    {mode === "register" && (
                                        <Field
                                            label="Your name"
                                            value={name}
                                            onChangeText={setName}
                                            autoComplete="name"
                                            textContentType="name"
                                            placeholder="Juan Dela Cruz"
                                            editable={!busy}
                                            maxLength={255}
                                        />
                                    )}
                                    <Field
                                        label="Email address"
                                        value={email}
                                        onChangeText={setEmail}
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        autoComplete="email"
                                        textContentType="emailAddress"
                                        placeholder="you@example.com"
                                        editable={!busy}
                                        maxLength={255}
                                    />
                                    {mode !== "forgot" && (
                                        <>
                                            <Field
                                                label="Password"
                                                value={password}
                                                onChangeText={setPassword}
                                                secureTextEntry={!showPassword}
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
                                                placeholder={
                                                    mode === "register"
                                                        ? "At least 8 characters"
                                                        : "Enter your password"
                                                }
                                                editable={!busy}
                                                maxLength={255}
                                                onSubmitEditing={() =>
                                                    void submit()
                                                }
                                            />
                                            <Pressable
                                                accessibilityRole="button"
                                                disabled={busy}
                                                onPress={() =>
                                                    setShowPassword(
                                                        !showPassword,
                                                    )
                                                }
                                                style={styles.passwordToggle}
                                            >
                                                <Text style={styles.textLink}>
                                                    {showPassword
                                                        ? "Hide password"
                                                        : "Show password"}
                                                </Text>
                                            </Pressable>
                                        </>
                                    )}
                                    {mode === "login" && (
                                        <Pressable
                                            accessibilityRole="button"
                                            disabled={busy}
                                            onPress={() => changeMode("forgot")}
                                            style={styles.forgot}
                                        >
                                            <Text style={styles.textLink}>
                                                Forgot password?
                                            </Text>
                                        </Pressable>
                                    )}
                                    <Button
                                        title={
                                            busy
                                                ? "Please wait…"
                                                : mode === "register"
                                                  ? "Create account"
                                                  : mode === "forgot"
                                                    ? "Send reset link"
                                                    : "Sign in"
                                        }
                                        onPress={() => void submit()}
                                        disabled={busy}
                                    />
                                    <View style={styles.switchRow}>
                                        <Text style={styles.small}>
                                            {mode === "login"
                                                ? "New around here?"
                                                : mode === "register"
                                                  ? "Already have an account?"
                                                  : "Remember your password?"}
                                        </Text>
                                        <Pressable
                                            accessibilityRole="button"
                                            disabled={busy}
                                            onPress={() =>
                                                changeMode(
                                                    mode === "login"
                                                        ? "register"
                                                        : "login",
                                                )
                                            }
                                        >
                                            <Text style={styles.textLink}>
                                                {mode === "login"
                                                    ? "Create an account"
                                                    : "Sign in"}
                                            </Text>
                                        </Pressable>
                                    </View>
                                </View>
                            )}
                        </>
                    )}
                    <View style={styles.footer}>
                        <View style={styles.footerLine} />
                        <Text style={styles.small}>
                            Your account, thoughtfully protected.
                        </Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

export default function App() {
    return (
        <SafeAreaProvider>
            <AuthProvider session={session}>
                <AvatarProvider>
                    <Screens />
                </AvatarProvider>
            </AuthProvider>
        </SafeAreaProvider>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    safe: { flex: 1, backgroundColor: "#f8f9f5" },
    page: {
        flexGrow: 1,
        paddingHorizontal: 28,
        paddingVertical: 28,
        maxWidth: 520,
        width: "100%",
        alignSelf: "center",
    },
    header: { flexDirection: "row", alignItems: "center", gap: 10 },
    mark: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: "#164f44",
        alignItems: "center",
        justifyContent: "center",
    },
    markText: {
        color: "#deebac",
        fontSize: 32,
        lineHeight: 34,
        fontWeight: "600",
    },
    brand: {
        fontSize: 21,
        fontWeight: "600",
        color: "#202c28",
        letterSpacing: -0.6,
    },
    green: { color: "#164f44" },
    intro: { marginTop: 48, marginBottom: 28 },
    eyebrow: {
        color: "#65796d",
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 1.6,
    },
    title: {
        fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
        fontSize: 43,
        lineHeight: 49,
        color: "#202c28",
        letterSpacing: -1.2,
        marginTop: 16,
    },
    subtitle: { color: "#747a71", fontSize: 15, lineHeight: 24, marginTop: 14 },
    form: { gap: 18 },
    fieldGroup: { gap: 9 },
    label: { fontSize: 13, fontWeight: "500", color: "#414b42" },
    input: {
        height: 54,
        borderWidth: 1,
        borderColor: "#dcded5",
        borderRadius: 11,
        paddingHorizontal: 16,
        backgroundColor: "white",
        color: "#202c28",
        fontSize: 15,
    },
    passwordToggle: {
        alignSelf: "flex-start",
        paddingVertical: 6,
        marginTop: -12,
    },
    forgot: { alignSelf: "flex-end", paddingVertical: 4, marginTop: -10 },
    textLink: {
        color: "#164f44",
        fontSize: 13,
        fontWeight: "600",
        paddingVertical: 5,
    },
    button: {
        minHeight: 54,
        borderRadius: 11,
        backgroundColor: "#164f44",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 20,
        paddingVertical: 14,
    },
    buttonText: { fontSize: 14, fontWeight: "600", color: "white" },
    buttonArrow: { fontSize: 22, color: "white" },
    secondaryButton: {
        backgroundColor: "white",
        borderWidth: 1,
        borderColor: "#dcded5",
    },
    secondaryText: { color: "#164f44" },
    dimmed: { opacity: 0.6 },
    switchRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 8,
    },
    small: { fontSize: 12, lineHeight: 20, color: "#81877c" },
    notice: {
        color: "#164f44",
        backgroundColor: "#e9eedf",
        borderRadius: 10,
        padding: 16,
        fontSize: 13,
        lineHeight: 21,
        marginBottom: 18,
    },
    error: { backgroundColor: "#fef0ee", color: "#a43b32" },
    card: {
        borderWidth: 1,
        borderColor: "#e3e5dd",
        borderRadius: 22,
        backgroundColor: "white",
        padding: 24,
    },
    profile: {
        alignItems: "center",
        paddingBottom: 26,
        gap: 8,
        borderBottomWidth: 1,
        borderBottomColor: "#eef0e8",
    },
    profileName: { color: "#202c28", fontSize: 20, fontWeight: "600" },
    profileEmail: { color: "#747a71", fontSize: 13 },
    detail: { marginTop: 24, gap: 8 },
    detailValue: { color: "#202c28", fontSize: 15 },
    actions: { gap: 12, marginTop: 28, marginBottom: 16 },
    footer: { marginTop: 40, paddingTop: 16, alignItems: "center", gap: 16 },
    footerLine: { height: 1, backgroundColor: "#e3e5dd", width: "100%" },
    loading: {
        flex: 1,
        minHeight: 300,
        alignItems: "center",
        justifyContent: "center",
    },
});
