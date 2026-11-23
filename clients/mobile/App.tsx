import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Linking, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Crypto from "expo-crypto";
import { AuthProvider, useAuth } from "@untangph/auth/react";
import { configureFinanceIds } from "../shared/finance";
import { session } from "./src/session";
import { AvatarProvider } from "./src/Avatar";
import { AuthScreen } from "./src/AuthScreen";
import { PinGate } from "./src/PinSecurity";
import { WorkspaceApp } from "./src/WorkspaceApp";
import { parseAppLink } from "./src/links";
import type { AppLink } from "./src/links";
import { colors, s } from "./src/ui";
import { WalletLogo } from "./src/Icons";

configureFinanceIds(Crypto.randomUUID);

function AppContent() {
    const { status, user, pinStatus } = useAuth();
    const [link, setLink] = useState<AppLink | null>(null);
    const clearLink = useCallback(() => setLink(null), []);
    useEffect(() => {
        const open = (url: string) => {
            const target = parseAppLink(url);
            if (target) setLink(target);
        };
        void Linking.getInitialURL()
            .then((url) => {
                if (url) open(url);
            })
            .catch(() => {});
        const links = Linking.addEventListener("url", ({ url }) => open(url));
        const foreground = AppState.addEventListener("change", (next) => {
            if (next !== "active") session.lock();
            if (
                next === "active" &&
                session.getSnapshot().status === "authenticated"
            )
                void session.refresh().catch(() => {});
        });
        return () => {
            links.remove();
            foreground.remove();
        };
    }, []);
    if (status === "loading")
        return (
            <View
                style={{
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.paper,
                    gap: 20,
                }}
            >
                <WalletLogo size={52} />
                <ActivityIndicator color={colors.teal} />
                <Text style={s.caption}>Opening your workspace…</Text>
            </View>
        );
    if (!user || link?.type === "reset")
        return (
            <AuthScreen
                reset={link?.type === "reset" ? link : undefined}
                clearReset={clearLink}
            />
        );
    if (pinStatus !== "unlocked") return <PinGate />;
    return (
        <AvatarProvider>
            <WorkspaceApp key={user.id} link={link} clearLink={clearLink} />
        </AvatarProvider>
    );
}

export default function App() {
    return (
        <SafeAreaProvider>
            <AuthProvider session={session}>
                <StatusBar style="dark" />
                <AppContent />
            </AuthProvider>
        </SafeAreaProvider>
    );
}
