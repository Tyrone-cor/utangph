import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AppState, Image, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@untangph/auth/react";
import { subscribeAvatar } from "./avatarEvents";
import { colors } from "./theme";

const ProfileContext = createContext<{
    userId?: string;
    avatar?: string | null;
}>({});

export function AvatarProvider({ children }: { children: ReactNode }) {
    const { session, user } = useAuth();
    const userId = user?.id;
    const [saved, setSaved] = useState<{
        userId: string;
        avatar?: string | null;
    }>();
    useEffect(() => {
        if (!userId) return;
        let controller: AbortController | undefined;
        const refresh = () => {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            void session.api
                .request<{
                    data: {
                        state: { profile?: { avatar?: string | null } } | null;
                    };
                }>("/workspace", { signal: request.signal })
                .then(({ body }) => {
                    if (!request.signal.aborted)
                        setSaved({
                            userId,
                            avatar: body?.data?.state?.profile?.avatar,
                        });
                })
                .catch(() => {
                    // Continue displaying the public photo when the workspace is unavailable.
                });
        };
        const unsubscribe = subscribeAvatar((id, avatar) => {
            if (id === userId) {
                controller?.abort();
                setSaved({ userId: id, avatar });
            }
        });
        refresh();
        const subscription = AppState.addEventListener("change", (next) => {
            if (next === "active") refresh();
        });
        return () => {
            controller?.abort();
            unsubscribe();
            subscription.remove();
        };
    }, [session, userId]);
    const privateAvatar = saved?.userId === userId ? saved?.avatar : undefined;
    const avatar =
        privateAvatar === undefined ? user?.public_avatar : privateAvatar;
    return (
        <ProfileContext.Provider value={{ userId, avatar }}>
            {children}
        </ProfileContext.Provider>
    );
}

export function Avatar({
    name,
    src,
    accountId,
    large = false,
}: {
    name: string;
    src?: string | null;
    accountId?: string;
    large?: boolean;
}) {
    const profile = useContext(ProfileContext);
    const source =
        accountId && accountId === profile.userId ? profile.avatar : src;
    const [failedSource, setFailedSource] = useState<string | null>(null);
    return (
        <View
            style={[styles.avatar, large && styles.large]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            {source && source !== failedSource ? (
                <Image
                    key={source}
                    source={{ uri: source }}
                    style={styles.photo}
                    onError={() => setFailedSource(source)}
                />
            ) : (
                <Text style={[styles.initials, large && styles.largeInitials]}>
                    {name
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toLocaleUpperCase()}
                </Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.sage,
        borderWidth: 1,
        borderColor: colors.line,
    },
    large: { width: 80, height: 80, borderRadius: 40, marginBottom: 4 },
    photo: { width: "100%", height: "100%" },
    initials: { fontSize: 14, fontWeight: "600", color: colors.dark },
    largeInitials: { fontSize: 28 },
});
