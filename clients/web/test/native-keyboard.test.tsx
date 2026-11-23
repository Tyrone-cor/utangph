// @vitest-environment jsdom
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRef } from "react";
import type { ComponentRef, ReactNode } from "react";
import type {
    KeyboardAvoidingViewProps,
    KeyboardEvent,
    LayoutChangeEvent,
    ScrollView,
    ScrollViewProps,
    TextInputProps,
    ViewProps,
} from "react-native";
import { KeyboardScrollView } from "../../mobile/src/KeyboardScrollView";
import { Field, Sheet } from "../../mobile/src/ui";

const native = vi.hoisted(() => ({
    platform: "android",
    keyboardY: undefined as number | undefined,
    viewport: { top: 100, height: 600 },
    focusedLabel: "",
    inputs: new Map<string, { top: number; height: number }>(),
    listeners: new Map<string, Set<(event: KeyboardEvent) => void>>(),
    frames: new Map<number, FrameRequestCallback>(),
    nextFrame: 0,
    scrollTo: vi.fn(),
    scrollProps: null as ScrollViewProps | null,
    avoidingProps: null as KeyboardAvoidingViewProps | null,
    containerProps: null as ViewProps | null,
}));

vi.mock("../../mobile/src/Icons", () => ({ Icon: () => null }));
vi.mock("react-native-safe-area-context", async () => {
    const { createElement } = await import("react");
    return {
        SafeAreaView: ({ children }: { children: ReactNode }) =>
            createElement("div", null, children),
    };
});
vi.mock("react-native", async () => {
    const { createElement, forwardRef, useImperativeHandle } =
        await import("react");
    const PlainView = ({ children }: { children: ReactNode }) =>
        createElement("div", null, children);
    const View = forwardRef(function NativeView(props: ViewProps, ref) {
        if (props.onLayout) native.containerProps = props;
        useImperativeHandle(
            ref,
            () => ({
                measureInWindow: (callback: (x: number, y: number) => void) =>
                    callback(0, native.viewport.top),
            }),
            [],
        );
        return createElement("div", null, props.children);
    });
    return {
        View,
        AccessibilityInfo: {
            isReduceMotionEnabled: async () => true,
            addEventListener: () => ({ remove() {} }),
        },
        Text: PlainView,
        Pressable: PlainView,
        ActivityIndicator: () => null,
        Modal: PlainView,
        StyleSheet: { create: (styles: unknown) => styles },
        Platform: {
            get OS() {
                return native.platform;
            },
        },
        Keyboard: {
            metrics: () =>
                native.keyboardY === undefined
                    ? undefined
                    : { screenY: native.keyboardY },
            isVisible: () => native.keyboardY !== undefined,
            addListener(
                name: string,
                callback: (event: KeyboardEvent) => void,
            ) {
                const listeners = native.listeners.get(name) ?? new Set();
                listeners.add(callback);
                native.listeners.set(name, listeners);
                return { remove: () => listeners.delete(callback) };
            },
        },
        KeyboardAvoidingView: function Avoiding(
            props: KeyboardAvoidingViewProps,
        ) {
            native.avoidingProps = props;
            return createElement("div", null, props.children);
        },
        ScrollView: forwardRef(function Scroll(props: ScrollViewProps, ref) {
            native.scrollProps = props;
            useImperativeHandle(
                ref,
                () => ({
                    scrollTo: native.scrollTo,
                    measureInWindow: (
                        callback: (
                            x: number,
                            y: number,
                            width: number,
                            height: number,
                        ) => void,
                    ) =>
                        callback(
                            0,
                            native.viewport.top,
                            360,
                            native.viewport.height,
                        ),
                }),
                [],
            );
            return createElement("div", null, props.children);
        }),
        TextInput: forwardRef(function Input(props: TextInputProps, ref) {
            const label = props.accessibilityLabel!;
            useImperativeHandle(
                ref,
                () => ({
                    isFocused: () => native.focusedLabel === label,
                    measureInWindow: (
                        callback: (
                            x: number,
                            y: number,
                            width: number,
                            height: number,
                        ) => void,
                    ) => {
                        const bounds = native.inputs.get(label)!;
                        callback(0, bounds.top, 300, bounds.height);
                    },
                }),
                [label],
            );
            return createElement("input", {
                "aria-label": label,
                onFocus: (
                    event: Parameters<
                        NonNullable<TextInputProps["onFocus"]>
                    >[0],
                ) => {
                    native.focusedLabel = label;
                    props.onFocus?.(event);
                },
                onBlur: (
                    event: Parameters<NonNullable<TextInputProps["onBlur"]>>[0],
                ) => {
                    if (native.focusedLabel === label) native.focusedLabel = "";
                    props.onBlur?.(event);
                },
            });
        }),
    };
});

function flushFrames() {
    act(() => {
        const frames = [...native.frames.values()];
        native.frames.clear();
        frames.forEach((callback) => callback(0));
    });
}

function keyboard(name = "keyboardDidShow", top = 400) {
    native.keyboardY = name === "keyboardDidHide" ? undefined : top;
    act(() => {
        native.listeners.get(name)?.forEach((callback) =>
            callback({
                endCoordinates: {
                    screenY: top,
                    screenX: 0,
                    width: 360,
                    height: 800 - top,
                },
                duration: 250,
                easing: "keyboard",
                startCoordinates: {
                    screenY: 800,
                    screenX: 0,
                    width: 360,
                    height: 0,
                },
                isEventFromThisApp: true,
            }),
        );
    });
    flushFrames();
}

function layout() {
    act(() =>
        native.scrollProps?.onLayout?.({
            nativeEvent: {
                layout: {
                    x: 0,
                    y: 0,
                    width: 360,
                    height: native.viewport.height,
                },
            },
        } as LayoutChangeEvent),
    );
    flushFrames();
}

beforeEach(() => {
    native.platform = "android";
    native.keyboardY = undefined;
    native.focusedLabel = "";
    native.viewport = { top: 100, height: 600 };
    native.inputs.clear();
    native.listeners.clear();
    native.frames.clear();
    native.scrollTo.mockClear();
    native.inputs.set("First", { top: 180, height: 50 });
    native.inputs.set("Last", { top: 550, height: 50 });
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
        const id = ++native.nextFrame;
        native.frames.set(id, callback);
        return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) =>
        native.frames.delete(id),
    );
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it.each(["android", "ios"])(
    "reveals a bottom input when the %s keyboard opens",
    (platform) => {
        native.platform = platform;
        render(
            <KeyboardScrollView>
                <Field label="Last" />
            </KeyboardScrollView>,
        );
        fireEvent.focus(screen.getByLabelText("Last"));
        flushFrames();
        expect(native.scrollTo).not.toHaveBeenCalled();
        keyboard();
        const { y, animated } = native.scrollTo.mock.lastCall![0];
        expect(550 + 50 - y).toBeLessThan(400);
        expect(550 - y).toBeGreaterThanOrEqual(native.viewport.top);
        expect(animated).toBe(true);
        expect(native.avoidingProps?.enabled).toBe(platform === "android");
        expect(native.avoidingProps?.behavior).toBe("padding");
        expect(native.scrollProps?.automaticallyAdjustKeyboardInsets).toBe(
            platform === "ios",
        );
    },
);

it("reveals a newly focused input with the keyboard already open and preserves field callbacks", () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    native.keyboardY = 400;
    render(
        <KeyboardScrollView>
            <Field label="First" />
            <Field label="Last" onFocus={onFocus} onBlur={onBlur} />
        </KeyboardScrollView>,
    );
    fireEvent.focus(screen.getByLabelText("First"));
    flushFrames();
    expect(native.scrollTo).not.toHaveBeenCalled();
    fireEvent.blur(screen.getByLabelText("First"));
    fireEvent.focus(screen.getByLabelText("Last"));
    flushFrames();
    expect(native.scrollTo).toHaveBeenCalledOnce();
    expect(onFocus).toHaveBeenCalledOnce();
    fireEvent.blur(screen.getByLabelText("Last"));
    keyboard("keyboardDidChangeFrame", 350);
    expect(onBlur).toHaveBeenCalledOnce();
    expect(native.scrollTo).toHaveBeenCalledOnce();
});

it("remeasures after the viewport shrinks, accounting for the existing scroll position", () => {
    native.keyboardY = 500;
    native.inputs.set("Last", { top: 420, height: 50 });
    render(
        <KeyboardScrollView>
            <Field label="Last" />
        </KeyboardScrollView>,
    );
    fireEvent.focus(screen.getByLabelText("Last"));
    flushFrames();
    expect(native.scrollTo).not.toHaveBeenCalled();
    act(() =>
        native.scrollProps?.onScroll?.({
            nativeEvent: { contentOffset: { x: 0, y: 120 } },
        } as Parameters<NonNullable<ScrollViewProps["onScroll"]>>[0]),
    );
    native.viewport.height = 300;
    layout();
    const { y } = native.scrollTo.mock.lastCall![0];
    expect(420 + 50 - (y - 120)).toBeLessThan(400);
    native.scrollTo.mockClear();
    keyboard("keyboardDidChangeFrame", 350);
    expect(native.scrollTo.mock.lastCall![0].y).toBeGreaterThan(y);
});

it("keeps modal multiline fields visible after content changes", () => {
    native.keyboardY = 400;
    native.inputs.set("Last", { top: 250, height: 96 });
    render(
        <Sheet title="Edit" onClose={() => {}}>
            <Field label="Last" multiline />
        </Sheet>,
    );
    fireEvent.focus(screen.getByLabelText("Last"));
    flushFrames();
    expect(native.scrollTo).not.toHaveBeenCalled();
    native.inputs.set("Last", { top: 450, height: 96 });
    act(() => native.scrollProps?.onContentSizeChange?.(360, 1000));
    flushFrames();
    const { y } = native.scrollTo.mock.lastCall![0];
    expect(450 + 96 - y).toBeLessThan(400);
});

it("ignores fields in background screens and removes pending work on unmount", () => {
    const background = render(
        <KeyboardScrollView>
            <Field label="First" />
        </KeyboardScrollView>,
    );
    fireEvent.focus(screen.getByLabelText("First"));
    flushFrames();
    const foreground = render(
        <KeyboardScrollView>
            <Field label="Last" />
        </KeyboardScrollView>,
    );
    fireEvent.focus(screen.getByLabelText("Last"));
    keyboard();
    expect(native.scrollTo).toHaveBeenCalledOnce();
    native.scrollTo.mockClear();
    // An unmounted field must not be measured by a later keyboard or layout event.
    foreground.unmount();
    keyboard("keyboardDidChangeFrame", 300);
    expect(native.scrollTo).not.toHaveBeenCalled();
    background.unmount();
    expect(
        [...native.listeners.values()].every(
            (listeners) => listeners.size === 0,
        ),
    ).toBe(true);
    expect(native.frames.size).toBe(0);
});

it("cancels a pending reveal when the keyboard closes and forwards the native scroll ref", () => {
    const ref = createRef<ComponentRef<typeof ScrollView>>();
    native.keyboardY = 400;
    const view = render(
        <KeyboardScrollView ref={ref}>
            <Field label="Last" />
        </KeyboardScrollView>,
    );
    expect(ref.current?.scrollTo).toBe(native.scrollTo);
    fireEvent.focus(screen.getByLabelText("Last"));
    keyboard("keyboardDidHide");
    expect(native.scrollTo).not.toHaveBeenCalled();
    expect(native.frames.size).toBe(0);
    view.unmount();
    expect(ref.current).toBeNull();
});

it("measures the Android parent offset instead of hardcoding header and safe-area heights", () => {
    render(
        <KeyboardScrollView>
            <Field label="Last" />
        </KeyboardScrollView>,
    );
    act(() =>
        native.containerProps?.onLayout?.({
            nativeEvent: { layout: { x: 0, y: 60, width: 360, height: 600 } },
        } as LayoutChangeEvent),
    );
    expect(native.avoidingProps?.keyboardVerticalOffset).toBe(100);
});
