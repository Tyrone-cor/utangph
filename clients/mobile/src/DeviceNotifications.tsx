import { Linking, Text } from "react-native";
import type { DevicePush } from "./useDevicePush";
import { Button, Disclosure, Notice, s } from "./ui";

export function DeviceNotifications({
    push,
    prompt = false,
}: {
    push: DevicePush;
    prompt?: boolean;
}) {
    if (prompt && push.status !== "permission") return null;
    return (
        <Disclosure
            title={prompt ? "Stay in the loop" : "Push notifications"}
            subtitle="Debt proposals, repayments, and reminders on your phone."
            icon="bell"
            initiallyOpen={prompt}
        >
            <Notice error={push.status === "error"}>{push.message}</Notice>
            {push.status === "enabled" ? (
                <Button
                    title="Disable device notifications"
                    icon="bell"
                    secondary
                    busy={push.busy}
                    onPress={() => void push.disable()}
                />
            ) : push.status === "blocked" ? (
                <Button
                    title="Open phone notification settings"
                    icon="settings"
                    secondary
                    busy={push.busy}
                    onPress={() =>
                        void Linking.openSettings().catch(() => push.refresh())
                    }
                />
            ) : (
                <Button
                    title="Enable device notifications"
                    icon="bell"
                    busy={push.busy}
                    disabled={
                        push.status === "unavailable" ||
                        push.status === "checking"
                    }
                    onPress={() => void push.enable()}
                />
            )}
            {!prompt && (
                <>
                    <Button
                        title="Refresh notification status"
                        icon="refresh"
                        secondary
                        compact
                        busy={push.busy}
                        onPress={() => void push.refresh()}
                    />
                    <Text style={s.caption}>
                        Notification permissions and quiet modes are controlled
                        by your phone. In-app updates remain available.
                    </Text>
                </>
            )}
        </Disclosure>
    );
}
