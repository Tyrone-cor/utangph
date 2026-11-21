import {
    createContext,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ComponentRef, Ref } from "react";
import {
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    View,
} from "react-native";
import type { KeyboardEvent, ScrollViewProps, TextInput } from "react-native";

type InputInstance = ComponentRef<typeof TextInput>;
type ScrollInstance = ComponentRef<typeof ScrollView>;

const inputSpacing = 16;

export const KeyboardFocusContext = createContext<{
    focus: (input: InputInstance | null) => void;
    blur: (input: InputInstance | null) => void;
} | null>(null);

export function KeyboardScrollView({
    ref,
    children,
    style,
    onLayout,
    onScroll,
    onContentSizeChange,
    ...props
}: ScrollViewProps & { ref?: Ref<ScrollInstance> }) {
    const scroll = useRef<ScrollInstance | null>(null);
    const container = useRef<ComponentRef<typeof View>>(null);
    const focused = useRef<InputInstance | null>(null);
    const offset = useRef(0);
    const frame = useRef<number | null>(null);
    const keyboardTop = useRef<number | undefined>(Keyboard.metrics()?.screenY);
    const [keyboardVerticalOffset, setKeyboardVerticalOffset] = useState(0);

    const revealFocusedInput = useCallback(() => {
        if (frame.current !== null) cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(() => {
            frame.current = null;
            const input = focused.current;
            const viewport = scroll.current;
            const keyboardY =
                keyboardTop.current ?? Keyboard.metrics()?.screenY;
            if (
                !input ||
                !input.isFocused() ||
                !viewport ||
                keyboardY === undefined
            )
                return;

            viewport.measureInWindow((_x, top, _width, height) => {
                input.measureInWindow(
                    (_inputX, inputTop, _inputWidth, inputHeight) => {
                        if (
                            focused.current !== input ||
                            scroll.current !== viewport ||
                            !input.isFocused() ||
                            !Keyboard.isVisible()
                        )
                            return;
                        const bottom =
                            Math.min(top + height, keyboardY) - inputSpacing;
                        // Prefer the top when a multiline input is taller than the viewport.
                        const visibleHeight = Math.max(
                            0,
                            Math.min(inputHeight, bottom - top - inputSpacing),
                        );
                        const delta =
                            inputTop < top + inputSpacing
                                ? inputTop - top - inputSpacing
                                : Math.max(
                                      0,
                                      inputTop + visibleHeight - bottom,
                                  );
                        if (delta !== 0) {
                            viewport.scrollTo({
                                y: Math.max(0, offset.current + delta),
                                animated: true,
                            });
                        }
                    },
                );
            });
        });
    }, []);

    const focus = useMemo(
        () => ({
            focus(input: InputInstance | null) {
                focused.current = input;
                revealFocusedInput();
            },
            blur(input: InputInstance | null) {
                if (focused.current === input) focused.current = null;
            },
        }),
        [revealFocusedInput],
    );

    useEffect(() => {
        const updateKeyboard = (event: KeyboardEvent) => {
            keyboardTop.current = event.endCoordinates.screenY;
            revealFocusedInput();
        };
        const shown = Keyboard.addListener("keyboardDidShow", updateKeyboard);
        const changed = Keyboard.addListener(
            "keyboardDidChangeFrame",
            updateKeyboard,
        );
        const hidden = Keyboard.addListener("keyboardDidHide", () => {
            keyboardTop.current = undefined;
            if (frame.current !== null) cancelAnimationFrame(frame.current);
            frame.current = null;
        });
        return () => {
            shown.remove();
            changed.remove();
            hidden.remove();
            if (frame.current !== null) cancelAnimationFrame(frame.current);
        };
    }, [revealFocusedInput]);

    return (
        <View
            ref={container}
            collapsable={false}
            style={{ flex: 1 }}
            onLayout={() => {
                if (Platform.OS !== "android") return;
                container.current?.measureInWindow((_x, windowY) => {
                    setKeyboardVerticalOffset(windowY);
                });
            }}
        >
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                // Android edge-to-edge windows need explicit avoidance even with adjustResize.
                // iOS uses native ScrollView insets so pageSheet coordinates stay native.
                enabled={Platform.OS === "android"}
                behavior="padding"
                keyboardVerticalOffset={keyboardVerticalOffset}
            >
                <KeyboardFocusContext.Provider value={focus}>
                    <ScrollView
                        {...props}
                        ref={(view) => {
                            scroll.current = view;
                            if (typeof ref === "function") ref(view);
                            else if (ref) ref.current = view;
                        }}
                        style={[{ flex: 1 }, style]}
                        automaticallyAdjustKeyboardInsets={
                            Platform.OS === "ios"
                        }
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode={
                            Platform.OS === "ios" ? "interactive" : "on-drag"
                        }
                        scrollEventThrottle={16}
                        onLayout={(event) => {
                            onLayout?.(event);
                            revealFocusedInput();
                        }}
                        onContentSizeChange={(width, height) => {
                            onContentSizeChange?.(width, height);
                            revealFocusedInput();
                        }}
                        onScroll={(event) => {
                            offset.current = event.nativeEvent.contentOffset.y;
                            onScroll?.(event);
                        }}
                    >
                        {children}
                    </ScrollView>
                </KeyboardFocusContext.Provider>
            </KeyboardAvoidingView>
        </View>
    );
}
