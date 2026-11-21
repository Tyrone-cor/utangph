import { useContext, useEffect, useRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import {
    ActivityIndicator,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import type { TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "./Icons";
import { KeyboardFocusContext, KeyboardScrollView } from "./KeyboardScrollView";

export const colors = {
    paper: "#f5f8f6",
    white: "#ffffff",
    ink: "#203b32",
    muted: "#64766e",
    teal: "#087f72",
    dark: "#114b40",
    sage: "#e8f3ed",
    lime: "#dcf6c4",
    line: "#e5ece7",
    red: "#b64c48",
    rose: "#fff0ed",
    amber: "#94651e",
    sand: "#fff5df",
};

export function Button({
    title,
    onPress,
    secondary = false,
    danger = false,
    disabled = false,
    busy = false,
    compact = false,
    icon,
}: {
    title: string;
    onPress: () => void;
    secondary?: boolean;
    danger?: boolean;
    disabled?: boolean;
    busy?: boolean;
    compact?: boolean;
    icon?: string;
}) {
    const leadingIcon =
        icon ??
        (title.startsWith("+ ")
            ? "plus"
            : title.startsWith("← ")
              ? "arrowLeft"
              : undefined);
    const label = title.replace(/^[+←] /, "");
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: disabled || busy, busy }}
            disabled={disabled || busy}
            onPress={onPress}
            style={({ pressed }) => [
                s.button,
                secondary && s.secondary,
                danger && s.danger,
                compact && s.compact,
                (disabled || busy || pressed) && s.dim,
            ]}
        >
            {busy && (
                <ActivityIndicator
                    color={secondary ? colors.teal : colors.white}
                />
            )}
            {!busy && leadingIcon && (
                <Icon
                    name={leadingIcon}
                    color={
                        danger
                            ? colors.red
                            : secondary
                              ? colors.teal
                              : colors.white
                    }
                    size={18}
                />
            )}
            <Text
                style={[
                    s.buttonText,
                    secondary && s.secondaryText,
                    danger && { color: colors.red },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

export function Field({
    label,
    hint,
    icon,
    onFocus,
    onBlur,
    ...props
}: TextInputProps & { label: string; hint?: string; icon?: string }) {
    const input = useRef<ComponentRef<typeof TextInput>>(null);
    const keyboardFocus = useContext(KeyboardFocusContext);
    useEffect(() => {
        const field = input.current;
        return () => keyboardFocus?.blur(field);
    }, [keyboardFocus]);
    return (
        <View style={s.field}>
            <Text style={s.label}>{label}</Text>
            <View style={{ justifyContent: "center" }}>
                {icon && (
                    <View style={{ position: "absolute", left: 14, zIndex: 1 }}>
                        <Icon name={icon} color={colors.muted} size={18} />
                    </View>
                )}
                <TextInput
                    ref={input}
                    accessibilityLabel={label}
                    placeholderTextColor="#8b9a92"
                    style={[
                        s.input,
                        props.multiline && s.multiline,
                        icon ? { paddingLeft: 42 } : undefined,
                    ]}
                    {...props}
                    onFocus={(event) => {
                        keyboardFocus?.focus(input.current);
                        onFocus?.(event);
                    }}
                    onBlur={(event) => {
                        keyboardFocus?.blur(input.current);
                        onBlur?.(event);
                    }}
                />
            </View>
            {hint && <Text style={s.caption}>{hint}</Text>}
        </View>
    );
}

export function Choice<T extends string>({
    label,
    value,
    options,
    onChange,
}: {
    label?: string;
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (value: T) => void;
}) {
    return (
        <View style={s.field}>
            {label && <Text style={s.label}>{label}</Text>}
            <View style={s.wrap}>
                {options.map((option) => (
                    <Pressable
                        key={option.value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: value === option.value }}
                        onPress={() => onChange(option.value)}
                        style={[s.chip, value === option.value && s.chipActive]}
                    >
                        <Text
                            style={[
                                s.chipText,
                                value === option.value && s.chipTextActive,
                            ]}
                        >
                            {option.label}
                        </Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

export function Check({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (value: boolean) => void;
}) {
    return (
        <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => onChange(!checked)}
            style={s.checkRow}
        >
            <View
                style={[
                    s.check,
                    checked && {
                        backgroundColor: colors.teal,
                        borderColor: colors.teal,
                    },
                ]}
            >
                {checked && (
                    <Icon name="check" size={16} color={colors.white} />
                )}
            </View>
            <Text style={[s.body, { flex: 1 }]}>{label}</Text>
        </Pressable>
    );
}

export function Notice({
    children,
    error = false,
}: {
    children?: ReactNode;
    error?: boolean;
}) {
    return children ? (
        <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[s.notice, error && { backgroundColor: colors.rose }]}
        >
            <Text style={[s.body, { color: error ? colors.red : colors.dark }]}>
                {children}
            </Text>
        </View>
    ) : null;
}

export function Card({ children }: { children: ReactNode }) {
    return <View style={s.card}>{children}</View>;
}
export function Heading({
    title,
    subtitle,
    action,
    onAction,
}: {
    title: string;
    subtitle?: string;
    action?: string;
    onAction?: () => void;
}) {
    return (
        <View style={s.sectionHeading}>
            <View style={{ flex: 1, gap: 5 }}>
                <Text accessibilityRole="header" style={s.h2}>
                    {title}
                </Text>
                {subtitle && <Text style={s.caption}>{subtitle}</Text>}
            </View>
            {action && (
                <Pressable
                    accessibilityRole="button"
                    onPress={onAction}
                    style={s.textButton}
                >
                    <Text style={s.link}>{action}</Text>
                </Pressable>
            )}
        </View>
    );
}
export function Empty({
    title,
    description,
    action,
    onAction,
}: {
    title: string;
    description: string;
    action?: string;
    onAction?: () => void;
}) {
    return (
        <View style={s.empty}>
            <View style={s.emptyMark}>
                <Icon name="empty" size={28} />
            </View>
            <Text style={s.h2}>{title}</Text>
            <Text style={[s.body, { textAlign: "center" }]}>{description}</Text>
            {action && onAction && (
                <Button title={action} onPress={onAction} secondary compact />
            )}
        </View>
    );
}
export function Badge({ label }: { label: string }) {
    const warning = ["overdue", "disputed", "cancelled", "rejected"].includes(
        label,
    );
    const pending = [
        "pending",
        "submitted",
        "scheduled",
        "pledged",
        "partial",
    ].includes(label);
    return (
        <View
            style={[
                s.badge,
                {
                    backgroundColor: warning
                        ? colors.rose
                        : pending
                          ? colors.sand
                          : colors.sage,
                },
            ]}
        >
            <Text
                style={[
                    s.badgeText,
                    {
                        color: warning
                            ? colors.red
                            : pending
                              ? colors.amber
                              : colors.teal,
                    },
                ]}
            >
                {label.replace(/-/g, " ")}
            </Text>
        </View>
    );
}
export function Sheet({
    title,
    subtitle,
    children,
    onClose,
    busy = false,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    onClose: () => void;
    busy?: boolean;
}) {
    return (
        <Modal
            visible
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => {
                if (!busy) onClose();
            }}
        >
            <SafeAreaView style={s.sheet} edges={["top", "bottom"]}>
                <View style={s.sheetHeader}>
                    <View style={{ flex: 1, gap: 5 }}>
                        <Text accessibilityRole="header" style={s.h1}>
                            {title}
                        </Text>
                        {subtitle && <Text style={s.caption}>{subtitle}</Text>}
                    </View>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                        disabled={busy}
                        onPress={onClose}
                        style={s.iconButton}
                    >
                        <Icon name="close" size={24} color={colors.muted} />
                    </Pressable>
                </View>
                <KeyboardScrollView contentContainerStyle={s.sheetContent}>
                    {children}
                </KeyboardScrollView>
            </SafeAreaView>
        </Modal>
    );
}

export const s = StyleSheet.create({
    flex: { flex: 1 },
    page: {
        padding: 22,
        paddingBottom: 36,
        gap: 22,
        width: "100%",
        maxWidth: 760,
        alignSelf: "center",
    },
    h1: {
        fontSize: 28,
        fontWeight: "700",
        letterSpacing: -0.9,
        color: colors.ink,
    },
    h2: {
        fontSize: 18,
        fontWeight: "700",
        letterSpacing: -0.4,
        color: colors.ink,
    },
    body: { fontSize: 14, color: colors.muted, lineHeight: 22 },
    caption: { fontSize: 12, color: colors.muted, lineHeight: 18 },
    eyebrow: {
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 1.6,
        color: colors.teal,
    },
    label: { fontSize: 13, color: colors.ink, fontWeight: "600" },
    bold: { fontSize: 14, color: colors.ink, fontWeight: "600" },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    between: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    stack: { gap: 16 },
    line: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
    card: {
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 22,
        padding: 20,
        gap: 16,
    },
    sectionHeading: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    button: {
        minHeight: 50,
        borderRadius: 14,
        backgroundColor: colors.teal,
        paddingHorizontal: 20,
        paddingVertical: 14,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 9,
    },
    buttonText: {
        flexShrink: 1,
        color: colors.white,
        fontSize: 14,
        fontWeight: "600",
        textAlign: "center",
    },
    secondary: { backgroundColor: colors.sage },
    secondaryText: { color: colors.dark },
    danger: { backgroundColor: colors.rose },
    compact: { paddingHorizontal: 15, paddingVertical: 11, minHeight: 44 },
    dim: { opacity: 0.5 },
    textButton: {
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 4,
    },
    link: { color: colors.teal, fontWeight: "600", fontSize: 13 },
    iconButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.sage,
        borderRadius: 14,
    },
    field: { gap: 9 },
    input: {
        minHeight: 50,
        borderWidth: 1,
        borderColor: "#dce6df",
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        color: colors.ink,
        fontSize: 15,
        backgroundColor: colors.white,
    },
    multiline: { minHeight: 96, textAlignVertical: "top" },
    chip: {
        minHeight: 44,
        justifyContent: "center",
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
    },
    chipActive: { backgroundColor: colors.dark, borderColor: colors.dark },
    chipText: { color: colors.muted, fontSize: 13, fontWeight: "500" },
    chipTextActive: { color: colors.white },
    notice: { padding: 15, backgroundColor: colors.sage, borderRadius: 14 },
    badge: {
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 7,
        alignSelf: "flex-start",
    },
    badgeText: { fontSize: 10, fontWeight: "600", textTransform: "capitalize" },
    checkRow: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 44,
        gap: 11,
        paddingVertical: 6,
    },
    check: {
        width: 23,
        height: 23,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: "#b9ccc0",
        alignItems: "center",
        justifyContent: "center",
    },
    checkMark: { color: colors.white, fontSize: 15, fontWeight: "700" },
    empty: {
        alignItems: "center",
        gap: 14,
        paddingVertical: 28,
        paddingHorizontal: 16,
    },
    emptyMark: {
        width: 62,
        height: 62,
        borderRadius: 22,
        backgroundColor: colors.sage,
        alignItems: "center",
        justifyContent: "center",
    },
    sheet: { flex: 1, backgroundColor: colors.paper },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 22,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
    },
    sheetContent: {
        padding: 22,
        paddingBottom: 42,
        gap: 20,
        width: "100%",
        maxWidth: 760,
        alignSelf: "center",
    },
});
