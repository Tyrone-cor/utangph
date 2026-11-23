import { useContext, useEffect, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import {
    ActivityIndicator,
    AccessibilityInfo,
    Animated,
    Keyboard,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    ScrollView,
    TextInput,
    View,
} from "react-native";
import type { PressableProps, TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "./Icons";
import { KeyboardFocusContext, KeyboardScrollView } from "./KeyboardScrollView";
import { colors, motion, radius, space, type } from "./theme";

export { colors } from "./theme";

/** One interaction treatment for native controls, cards and navigation. */
export function Touch({ style, disabled, ...props }: PressableProps) {
    return (
        <Pressable
            {...props}
            disabled={disabled}
            style={(state) => [
                { minHeight: 44 },
                typeof style === "function" ? style(state) : style,
                state.pressed && !disabled && s.pressed,
            ]}
        />
    );
}

function useReducedMotion() {
    const [reduced, setReduced] = useState(true);
    useEffect(() => {
        let active = true;
        void AccessibilityInfo.isReduceMotionEnabled()
            .then((value) => {
                if (active) setReduced(value);
            })
            .catch(() => {});
        const subscription = AccessibilityInfo.addEventListener(
            "reduceMotionChanged",
            setReduced,
        );
        return () => {
            active = false;
            subscription.remove();
        };
    }, []);
    return reduced;
}

export function Transition({
    children,
    changeKey,
}: {
    children: ReactNode;
    changeKey: string;
}) {
    const opacity = useRef(new Animated.Value(1)).current;
    const reduced = useReducedMotion();
    useEffect(() => {
        if (reduced) {
            opacity.setValue(1);
            return;
        }
        opacity.setValue(0.4);
        const animation = Animated.timing(opacity, {
            toValue: 1,
            duration: motion.enter,
            useNativeDriver: true,
        });
        animation.start();
        return () => {
            animation.stop();
            opacity.setValue(1);
        };
    }, [changeKey, opacity, reduced]);
    return (
        <Animated.View style={[s.stack, { gap: space.xxl, opacity }]}>
            {children}
        </Animated.View>
    );
}

export function ScreenTitle({
    title,
    subtitle,
    eyebrow,
}: {
    title: string;
    subtitle: string;
    eyebrow?: string;
}) {
    return (
        <View style={{ gap: space.sm }}>
            {eyebrow && <Text style={s.eyebrow}>{eyebrow}</Text>}
            <Text accessibilityRole="header" style={s.h1}>
                {title}
            </Text>
            <Text style={s.body}>{subtitle}</Text>
        </View>
    );
}

export function MenuRow({
    title,
    subtitle,
    icon,
    onPress,
}: {
    title: string;
    subtitle: string;
    icon: string;
    onPress: () => void;
}) {
    return (
        <Touch accessibilityRole="button" onPress={onPress} style={s.menuRow}>
            <View style={s.menuIcon}>
                <Icon name={icon} size={21} />
            </View>
            <View style={[s.flex, { gap: space.xs }]}>
                <Text style={s.bold}>{title}</Text>
                <Text style={s.caption}>{subtitle}</Text>
            </View>
            <Icon name="chevron" size={18} color={colors.muted} />
        </Touch>
    );
}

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
        <Touch
            accessibilityRole="button"
            accessibilityState={{ disabled: disabled || busy, busy }}
            disabled={disabled || busy}
            onPress={onPress}
            style={({ pressed }) => [
                s.button,
                secondary && s.secondary,
                danger && s.danger,
                compact && s.compact,
                (disabled || busy) && s.dim,
                pressed && s.pressed,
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
        </Touch>
    );
}

export function Field({
    label,
    hint,
    icon,
    onFocus,
    onBlur,
    style,
    trailing,
    prominent = false,
    ...props
}: TextInputProps & {
    label: string;
    hint?: string;
    icon?: string;
    trailing?: ReactNode;
    prominent?: boolean;
}) {
    const input = useRef<ComponentRef<typeof TextInput>>(null);
    const [focused, setFocused] = useState(false);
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
                    accessibilityHint={hint}
                    placeholderTextColor={colors.subtle}
                    selectionColor={colors.teal}
                    cursorColor={colors.teal}
                    {...props}
                    style={[
                        s.input,
                        prominent && s.inputAmount,
                        props.multiline && s.multiline,
                        icon ? { paddingLeft: 42 } : undefined,
                        trailing ? { paddingRight: 54 } : undefined,
                        props.editable === false && s.inputDisabled,
                        style,
                        focused && s.inputFocused,
                    ]}
                    onFocus={(event) => {
                        setFocused(true);
                        keyboardFocus?.focus(input.current);
                        onFocus?.(event);
                    }}
                    onBlur={(event) => {
                        setFocused(false);
                        keyboardFocus?.blur(input.current);
                        onBlur?.(event);
                    }}
                />
                {trailing && (
                    <View style={{ position: "absolute", right: 4 }}>
                        {trailing}
                    </View>
                )}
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
    segmented = false,
    horizontal = false,
}: {
    label?: string;
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (value: T) => void;
    segmented?: boolean;
    horizontal?: boolean;
}) {
    const choices = options.map((option) => (
        <Touch
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === option.value }}
            onPress={() => onChange(option.value)}
            style={[
                s.chip,
                segmented && s.segment,
                value === option.value && s.chipActive,
                segmented && value === option.value && s.segmentActive,
            ]}
        >
            <Text
                style={[s.chipText, value === option.value && s.chipTextActive]}
            >
                {option.label}
            </Text>
        </Touch>
    ));
    return (
        <View style={s.field}>
            {label && <Text style={s.label}>{label}</Text>}
            {horizontal ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        gap: space.sm,
                        paddingVertical: 2,
                    }}
                    accessibilityRole="radiogroup"
                >
                    {choices}
                </ScrollView>
            ) : (
                <View
                    accessibilityRole="radiogroup"
                    style={[s.wrap, segmented && s.segmented]}
                >
                    {choices}
                </View>
            )}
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
        <Touch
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
        </Touch>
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
            <Icon
                name="info"
                size={18}
                color={error ? colors.red : colors.teal}
            />
            <Text
                style={[
                    s.body,
                    s.flex,
                    { color: error ? colors.red : colors.dark },
                ]}
            >
                {children}
            </Text>
        </View>
    ) : null;
}

export function Card({
    children,
    highlight = false,
}: {
    children: ReactNode;
    highlight?: boolean;
}) {
    return (
        <View
            style={[
                s.card,
                highlight && {
                    borderColor: colors.highlightLine,
                    backgroundColor: colors.fieldSurface,
                },
            ]}
        >
            {children}
        </View>
    );
}

export function Disclosure({
    title,
    subtitle,
    icon,
    children,
    initiallyOpen = false,
}: {
    title: string;
    subtitle?: string;
    icon: string;
    children: ReactNode;
    initiallyOpen?: boolean;
}) {
    const [expanded, setExpanded] = useState(initiallyOpen);
    return (
        <Card>
            <Touch
                accessibilityRole="button"
                accessibilityLabel={title}
                accessibilityState={{ expanded }}
                onPress={() => {
                    Keyboard.dismiss();
                    setExpanded(!expanded);
                }}
                style={s.row}
            >
                <View style={s.menuIcon}>
                    <Icon name={icon} />
                </View>
                <View style={[s.flex, { gap: 4 }]}>
                    <Text style={s.bold}>{title}</Text>
                    {subtitle && <Text style={s.caption}>{subtitle}</Text>}
                </View>
                <View
                    style={{
                        transform: [{ rotate: expanded ? "180deg" : "0deg" }],
                    }}
                >
                    <Icon name="chevronDown" color={colors.muted} size={18} />
                </View>
            </Touch>
            <View
                style={[s.stack, { display: expanded ? "flex" : "none" }]}
                accessibilityElementsHidden={!expanded}
                importantForAccessibility={
                    expanded ? "auto" : "no-hide-descendants"
                }
            >
                {children}
            </View>
        </Card>
    );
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
                <Touch
                    accessibilityRole="button"
                    onPress={onAction}
                    style={s.textButton}
                >
                    <Text style={s.link}>{action}</Text>
                </Touch>
            )}
        </View>
    );
}
export function Empty({
    title,
    description,
    action,
    onAction,
    icon = "empty",
}: {
    title: string;
    description: string;
    action?: string;
    onAction?: () => void;
    icon?: string;
}) {
    return (
        <View style={s.empty}>
            <View style={s.emptyMark}>
                <Icon name={icon} size={28} />
            </View>
            <Text style={[s.h2, { textAlign: "center" }]}>{title}</Text>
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
    const pending =
        ["pending", "submitted", "scheduled", "pledged", "partial"].includes(
            label,
        ) || label.includes("pending");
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
    onBack,
    contentKey,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
    onClose: () => void;
    busy?: boolean;
    onBack?: () => void;
    contentKey?: string;
}) {
    const reducedMotion = useReducedMotion();
    return (
        <Modal
            visible
            animationType={reducedMotion ? "none" : "slide"}
            presentationStyle="pageSheet"
            onRequestClose={() => {
                if (!busy) (onBack ?? onClose)();
            }}
            allowSwipeDismissal={!busy}
        >
            <SafeAreaView
                style={s.sheet}
                edges={["top", "bottom", "left", "right"]}
            >
                <View style={s.sheetHandle} />
                <View style={s.sheetHeader}>
                    {onBack && (
                        <Touch
                            accessibilityRole="button"
                            accessibilityLabel="Back"
                            disabled={busy}
                            accessibilityState={{ disabled: busy }}
                            onPress={onBack}
                            style={s.iconButton}
                        >
                            <Icon name="arrowLeft" />
                        </Touch>
                    )}
                    <View style={{ flex: 1, gap: 5 }}>
                        <Text accessibilityRole="header" style={s.h2}>
                            {title}
                        </Text>
                        {subtitle && <Text style={s.caption}>{subtitle}</Text>}
                    </View>
                    <Touch
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                        disabled={busy}
                        accessibilityState={{ disabled: busy }}
                        onPress={onClose}
                        style={s.iconButton}
                    >
                        <Icon name="close" size={24} color={colors.muted} />
                    </Touch>
                </View>
                <KeyboardScrollView
                    key={contentKey}
                    contentContainerStyle={s.sheetContent}
                >
                    {children}
                </KeyboardScrollView>
            </SafeAreaView>
        </Modal>
    );
}

export const s = StyleSheet.create({
    flex: { flex: 1 },
    page: {
        padding: space.xl,
        paddingTop: space.xxl,
        paddingBottom: 40,
        gap: space.xxl,
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
    },
    h1: {
        fontSize: type.heading,
        fontWeight: "700",
        letterSpacing: -0.8,
        color: colors.ink,
        flexShrink: 1,
    },
    h2: {
        fontSize: type.title,
        fontWeight: "700",
        letterSpacing: -0.3,
        color: colors.ink,
        flexShrink: 1,
    },
    body: {
        fontSize: type.body,
        color: colors.muted,
        lineHeight: 23,
        flexShrink: 1,
    },
    caption: {
        fontSize: type.caption,
        color: colors.muted,
        lineHeight: 18,
        flexShrink: 1,
    },
    eyebrow: {
        fontSize: 11,
        fontWeight: "700",
        letterSpacing: 1.4,
        color: colors.teal,
    },
    label: { fontSize: type.small, color: colors.ink, fontWeight: "600" },
    bold: {
        fontSize: type.body,
        color: colors.ink,
        fontWeight: "600",
        flexShrink: 1,
    },
    amount: { fontVariant: ["tabular-nums"], letterSpacing: -0.4 },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    between: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    stack: { gap: space.lg },
    line: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
    card: {
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.xl,
        padding: space.xl,
        gap: space.lg,
    },
    sectionHeading: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    button: {
        minHeight: 52,
        borderRadius: radius.md,
        backgroundColor: colors.teal,
        paddingHorizontal: space.xl,
        paddingVertical: 15,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 9,
    },
    buttonText: {
        flexShrink: 1,
        color: colors.white,
        fontSize: type.body,
        fontWeight: "600",
        textAlign: "center",
    },
    secondary: {
        backgroundColor: colors.sage,
        borderWidth: 1,
        borderColor: colors.tealLine,
    },
    secondaryText: { color: colors.dark },
    danger: {
        backgroundColor: colors.rose,
        borderWidth: 1,
        borderColor: colors.roseLine,
    },
    compact: { paddingHorizontal: 15, paddingVertical: 11, minHeight: 44 },
    dim: { opacity: 0.5 },
    pressed: { opacity: 0.72 },
    textButton: {
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 4,
    },
    link: { color: colors.teal, fontWeight: "600", fontSize: type.small },
    iconButton: {
        minWidth: 44,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.paper,
        borderRadius: radius.md,
    },
    field: { gap: space.sm },
    input: {
        minHeight: 54,
        borderWidth: 1.5,
        borderColor: colors.line,
        borderRadius: radius.md,
        paddingHorizontal: space.lg,
        paddingVertical: 15,
        color: colors.ink,
        fontSize: type.body,
        backgroundColor: colors.white,
    },
    inputFocused: {
        borderColor: colors.teal,
        backgroundColor: colors.fieldSurface,
    },
    inputAmount: {
        fontSize: 28,
        fontWeight: "600",
        fontVariant: ["tabular-nums"],
        letterSpacing: -0.5,
        minHeight: 72,
        backgroundColor: colors.fieldSurface,
    },
    inputDisabled: { backgroundColor: colors.paper, color: colors.muted },
    multiline: { minHeight: 96, textAlignVertical: "top" },
    chip: {
        minHeight: 44,
        justifyContent: "center",
        borderRadius: radius.pill,
        paddingHorizontal: 14,
        paddingVertical: 11,
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: colors.line,
    },
    chipActive: { backgroundColor: colors.sage, borderColor: colors.teal },
    chipText: {
        color: colors.muted,
        fontSize: type.small,
        fontWeight: "500",
        textAlign: "center",
    },
    chipTextActive: { color: colors.dark, fontWeight: "700" },
    segmented: {
        backgroundColor: colors.track,
        padding: 4,
        borderRadius: radius.lg,
        gap: 4,
    },
    segment: {
        flex: 1,
        minWidth: 74,
        borderRadius: radius.md,
        backgroundColor: "transparent",
        borderColor: "transparent",
        paddingHorizontal: 8,
    },
    segmentActive: { backgroundColor: colors.white, borderColor: colors.line },
    notice: {
        padding: space.lg,
        backgroundColor: colors.sage,
        borderRadius: radius.md,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: space.sm,
    },
    badge: {
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: radius.pill,
        alignSelf: "flex-start",
    },
    badgeText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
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
        borderColor: colors.subtle,
        alignItems: "center",
        justifyContent: "center",
    },
    checkMark: { color: colors.white, fontSize: 15, fontWeight: "700" },
    empty: {
        alignItems: "center",
        gap: 14,
        paddingVertical: space.xxxl,
        paddingHorizontal: space.sm,
    },
    emptyMark: {
        width: 62,
        height: 62,
        borderRadius: radius.xl,
        backgroundColor: colors.sage,
        alignItems: "center",
        justifyContent: "center",
    },
    sheet: { flex: 1, backgroundColor: colors.paper },
    sheetHandle: {
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.handle,
        alignSelf: "center",
        marginTop: space.sm,
    },
    sheetHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: space.xl,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
    },
    sheetContent: {
        padding: space.xl,
        paddingBottom: 42,
        gap: space.xl,
        width: "100%",
        maxWidth: 680,
        alignSelf: "center",
    },
    menuRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingVertical: space.lg,
        minHeight: 76,
    },
    menuIcon: {
        width: 44,
        height: 44,
        borderRadius: radius.md,
        backgroundColor: colors.sage,
        alignItems: "center",
        justifyContent: "center",
    },
});
