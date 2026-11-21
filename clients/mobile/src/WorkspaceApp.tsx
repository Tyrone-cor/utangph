import { useDevicePush } from "./useDevicePush";
import { DeviceNotifications } from "./DeviceNotifications";
import { Icon } from "./Icons";
import { Search, Plus } from "./parity";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
    ActivityIndicator,
    Alert,
    BackHandler,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from "react-native";
import type { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as NotificationsApi from "expo-notifications";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import type { AppLink } from "./links";
import { useWorkspace } from "./useWorkspace";
import { Avatar } from "./Avatar";
import { Brand } from "./AuthScreen";
import {
    ContributionForm,
    DebtForm,
    GoalForm,
    GroupForm,
    InviteForm,
    PaymentForm,
    ProfileForm,
    ReminderForm,
    SplitForm,
} from "./forms";
import {
    BillDetail,
    Dashboard,
    DebtDetail,
    Groups,
    Notifications,
    Reminders,
    Reports,
    Settings,
    Tracker,
} from "./screens";
import type { Page, Workflow } from "./screens";
import { Invitation } from "./Invitation";
import { disableNativePush } from "./notifications";
import { Button, Card, Empty, Notice, Sheet, colors, s } from "./ui";
import { KeyboardScrollView } from "./KeyboardScrollView";

const tabs: { id: Page; label: string; icon: string }[] = [
    { id: "home", label: "Home", icon: "home" },
    { id: "tracker", label: "Utang", icon: "coins" },
    { id: "groups", label: "Groups", icon: "groups" },
    { id: "reminders", label: "Reminders", icon: "bell" },
    { id: "more", label: "More", icon: "menu" },
];
const titles: Record<Workflow["type"], string> = {
    search: "Find a little clarity.",
    add: "A little something to add?",
    "new-debt": "Add an utang",
    split: "Split a bill",
    "new-group": "Create your circle",
    profile: "Make yourself at home",
    debt: "The details",
    payment: "Record a payment",
    "edit-debt": "Edit your record",
    link: "Share this balance",
    bill: "Bill breakdown",
    reminder: "A friendly reminder",
    goal: "A shared goal",
    contribution: "Every little bit counts",
    invitation: "A shared record, by agreement",
    invite: "Invite the right person",
};

export function WorkspaceApp({
    link,
    clearLink,
}: {
    link: AppLink | null;
    clearLink: () => void;
}) {
    const { session, user } = useAuth();
    const workspace = useWorkspace();
    const push = useDevicePush(user!.id);
    const [page, setPage] = useState<Page>("home");
    const [groupId, setGroupId] = useState<string | null>(null);
    const [trackerDirection, setTrackerDirection] = useState("all");
    const [stack, setStack] = useState<Workflow[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
    const handledPush = useRef<string | null>(null);
    const workflow = stack.at(-1);
    const open = useCallback(
        (next: Workflow) => setStack((history) => [...history, next]),
        [],
    );
    const close = useCallback(() => {
        if (!workspace.busy && !submitting) {
            setStack((history) => history.slice(0, -1));
            workspace.setError("");
        }
    }, [workspace.busy, workspace.setError, submitting]);
    const complete = useCallback(() => {
        setStack((history) => history.slice(0, -1));
        workspace.setError("");
    }, [workspace.setError]);
    function navigate(next: Page, focus?: string) {
        setPage(next);
        setGroupId(next === "groups" ? (focus ?? null) : null);
        setTrackerDirection(next === "tracker" ? (focus ?? "all") : "all");
        scroll.current?.scrollTo({ y: 0, animated: false });
    }
    useEffect(() => {
        const listener = BackHandler.addEventListener(
            "hardwareBackPress",
            () => {
                if (workflow) {
                    close();
                    return true;
                }
                if (groupId) {
                    setGroupId(null);
                    return true;
                }
                if (page !== "home") {
                    setPage("home");
                    return true;
                }
                return false;
            },
        );
        return () => listener.remove();
    }, [workflow, close, groupId, page]);
    useEffect(() => {
        if (!workspace.ready || !link || link.type === "reset") return;
        setPage("tracker");
        setStack([
            link.type === "debt"
                ? { type: "debt", id: link.id }
                : { type: "invitation", token: link.token },
        ]);
        clearLink();
    }, [link, workspace.ready, clearLink]);
    useEffect(() => {
        let alive = true;
        const openNotification = (
            event: NotificationsApi.NotificationResponse,
        ) => {
            const request = event.notification.request;
            const recipientId: unknown = request.content.data?.recipient_id;
            if (recipientId && recipientId !== user?.id) return;
            if (handledPush.current === request.identifier) return;
            const debtId: unknown =
                event.notification.request.content.data?.debt_id;
            if (
                typeof debtId === "string" &&
                /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(debtId)
            ) {
                handledPush.current = request.identifier;
                setPage("tracker");
                setStack([{ type: "debt", id: `linked-${debtId}` }]);
                void workspace.refresh();
                const noticeId: unknown = request.content.data?.notification_id;
                if (
                    typeof noticeId === "string" &&
                    /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(noticeId)
                )
                    void workspace.readNotifications([`account-${noticeId}`]);
            }
        };
        const received = NotificationsApi.addNotificationReceivedListener(
            () => {
                void workspace.refresh();
            },
        );
        const responses =
            NotificationsApi.addNotificationResponseReceivedListener(
                openNotification,
            );
        void NotificationsApi.getLastNotificationResponseAsync()
            .then((event) => {
                if (alive && event) {
                    openNotification(event);
                    void NotificationsApi.clearLastNotificationResponseAsync();
                }
            })
            .catch(() => {});
        return () => {
            alive = false;
            received.remove();
            responses.remove();
        };
    }, [workspace.refresh, open, user?.id]);

    async function signOut() {
        try {
            if (user) await disableNativePush(user.id, false);
        } catch {
            /* Revoking the session still takes priority when a device cannot unregister. */
        }
        await session.logout();
    }
    const logout = () =>
        Alert.alert(
            "Sign out?",
            "Your saved records will be here when you return.",
            [
                { text: "Stay here", style: "cancel" },
                {
                    text: "Sign out",
                    onPress: () =>
                        void signOut().catch((failure) =>
                            workspace.setError(describeError(failure)),
                        ),
                },
            ],
        );
    const unread = workspace.state.notifications.filter((n) => !n.read).length;
    const activeTab = ["reports", "settings", "notifications", "plus"].includes(
        page,
    )
        ? "more"
        : page;
    const debt =
        workflow && "id" in workflow
            ? workspace.state.debts.find((d) => d.id === workflow.id)
            : undefined;
    const group =
        workflow && "groupId" in workflow
            ? workspace.state.groups.find((g) => g.id === workflow.groupId)
            : undefined;
    const bill =
        workflow?.type === "bill"
            ? workspace.state.bills.find((b) => b.id === workflow.id)
            : undefined;
    const props = { workspace, open };
    const formProps = {
        workspace,
        onDone: complete,
        onBusyChange: setSubmitting,
    };
    return (
        <SafeAreaView edges={["top", "left", "right", "bottom"]} style={w.safe}>
            <View style={w.header}>
                <Brand compact />
                <View style={[s.row, { gap: 9 }]}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Search"
                        onPress={() => open({ type: "search" })}
                        style={s.iconButton}
                    >
                        <Icon name="search" />
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                            unread
                                ? `Notifications, ${unread} unread`
                                : "Notifications"
                        }
                        onPress={() => navigate("notifications")}
                        style={s.iconButton}
                    >
                        <Icon name="bell" size={22} />
                        {unread > 0 && <View style={w.notificationDot} />}
                    </Pressable>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Your account"
                        onPress={() => navigate("settings")}
                    >
                        <Avatar
                            name={
                                workspace.state.profile.displayName ||
                                user?.name ||
                                "You"
                            }
                            accountId={user?.id}
                            src={
                                workspace.state.profile.avatar ??
                                user?.public_avatar
                            }
                        />
                    </Pressable>
                </View>
            </View>
            <KeyboardScrollView
                ref={scroll}
                contentContainerStyle={s.page}
                refreshControl={
                    <RefreshControl
                        refreshing={workspace.loading && workspace.ready}
                        onRefresh={() => void workspace.refresh()}
                        tintColor={colors.teal}
                        colors={[colors.teal]}
                    />
                }
            >
                <Notice error>{workspace.error}</Notice>
                <Notice>{workspace.message}</Notice>
                {workspace.conflict && (
                    <Button
                        title="Reload latest records"
                        secondary
                        onPress={() => void workspace.refresh()}
                    />
                )}
                {!workspace.ready ? (
                    <View style={w.loading}>
                        {workspace.loading ? (
                            <>
                                <ActivityIndicator
                                    size="large"
                                    color={colors.teal}
                                />
                                <Text style={s.body}>
                                    Getting your space ready…
                                </Text>
                            </>
                        ) : (
                            <>
                                <Empty
                                    title="Your records are waiting"
                                    description="We couldn’t load your workspace. Check your connection and try again."
                                    action="Try again"
                                    onAction={() => void workspace.refresh()}
                                />
                                <Button
                                    title="Sign out"
                                    secondary
                                    onPress={logout}
                                />
                            </>
                        )}
                    </View>
                ) : (
                    <>
                        {page === "home" && (
                            <>
                                <DeviceNotifications push={push} prompt />
                                <Dashboard {...props} navigate={navigate} />
                            </>
                        )}
                        {page === "tracker" && (
                            <Tracker
                                {...props}
                                initialDirection={trackerDirection}
                            />
                        )}
                        {page === "groups" && (
                            <Groups
                                {...props}
                                groupId={groupId}
                                selectGroup={setGroupId}
                            />
                        )}
                        {page === "reminders" && <Reminders {...props} />}
                        {page === "notifications" && (
                            <Notifications {...props} navigate={navigate} />
                        )}
                        {page === "plus" && <Plus />}
                        {page === "reports" && (
                            <Reports workspace={workspace} open={open} />
                        )}
                        {page === "settings" && (
                            <Settings {...props} logout={logout} push={push} />
                        )}
                        {page === "more" && (
                            <>
                                <View style={s.stack}>
                                    <Text style={s.eyebrow}>
                                        YOUR EVERYDAY SPACE
                                    </Text>
                                    <Text style={s.h1}>A little more.</Text>
                                    <Text style={s.body}>
                                        The details that bring it all together.
                                    </Text>
                                </View>
                                {[
                                    {
                                        title: "Reports & insights",
                                        subtitle: "See what comes and goes.",
                                        page: "reports",
                                    },
                                    {
                                        title: "Your account",
                                        subtitle:
                                            "Profile, payment details, and preferences.",
                                        page: "settings",
                                    },
                                    {
                                        title: "UtangPH Plus",
                                        subtitle:
                                            "Thoughtful extras, coming soon.",
                                        page: "plus",
                                    },
                                    {
                                        title: "Notifications",
                                        subtitle: `${unread} unread updates in your circle.`,
                                        page: "notifications",
                                    },
                                ].map((item) => (
                                    <Pressable
                                        accessibilityRole="button"
                                        key={item.page}
                                        onPress={() =>
                                            navigate(item.page as Page)
                                        }
                                    >
                                        <Card>
                                            <View style={s.between}>
                                                <View style={s.flex}>
                                                    <Text style={s.h2}>
                                                        {item.title}
                                                    </Text>
                                                    <Text style={s.body}>
                                                        {item.subtitle}
                                                    </Text>
                                                </View>
                                                <Icon name="arrow" />
                                            </View>
                                        </Card>
                                    </Pressable>
                                ))}
                                <Button
                                    title="+ Split a bill"
                                    secondary
                                    onPress={() => open({ type: "split" })}
                                />
                                <Button
                                    title="Sign out"
                                    danger
                                    onPress={logout}
                                />
                            </>
                        )}
                    </>
                )}
            </KeyboardScrollView>
            <View accessibilityRole="tablist" style={w.tabs}>
                {tabs.map((tab) => (
                    <Pressable
                        key={tab.id}
                        accessibilityRole="tab"
                        accessibilityLabel={tab.label}
                        accessibilityState={{ selected: activeTab === tab.id }}
                        onPress={() => navigate(tab.id)}
                        style={w.tab}
                    >
                        <View
                            style={[
                                w.tabIcon,
                                activeTab === tab.id && w.activeTabIcon,
                            ]}
                        >
                            <Icon
                                name={tab.icon}
                                size={23}
                                color={
                                    activeTab === tab.id
                                        ? colors.teal
                                        : "#7e8b84"
                                }
                            />
                        </View>
                        <Text
                            style={[
                                w.tabLabel,
                                activeTab === tab.id && {
                                    color: colors.teal,
                                    fontWeight: "700",
                                },
                            ]}
                        >
                            {tab.label}
                        </Text>
                    </Pressable>
                ))}
            </View>
            {workflow && (
                <Sheet
                    title={titles[workflow.type]}
                    onClose={close}
                    busy={workspace.busy || submitting}
                >
                    {workflow.type === "search" && (
                        <Search
                            workspace={workspace}
                            open={open}
                            onGroup={(id) => {
                                setGroupId(id);
                                setPage("groups");
                                setStack([]);
                            }}
                        />
                    )}
                    {workflow.type === "add" && (
                        <>
                            <Button
                                title="+ Add an utang"
                                onPress={() => open({ type: "new-debt" })}
                            />
                            <Button
                                title="÷ Split a bill"
                                secondary
                                onPress={() => open({ type: "split" })}
                            />
                            <Button
                                title="Create a group"
                                secondary
                                onPress={() => open({ type: "new-group" })}
                            />
                        </>
                    )}
                    {workflow.type === "new-debt" && (
                        <DebtForm {...formProps} />
                    )}
                    {workflow.type === "split" && (
                        <SplitForm
                            {...formProps}
                            groupId={groupId ?? undefined}
                        />
                    )}
                    {workflow.type === "new-group" && (
                        <GroupForm {...formProps} />
                    )}
                    {workflow.type === "profile" && (
                        <ProfileForm {...formProps} />
                    )}
                    {workflow.type === "invite" && debt && (
                        <InviteForm {...formProps} debt={debt} />
                    )}
                    {workflow.type === "reminder" && (
                        <ReminderForm
                            {...formProps}
                            debt={
                                workflow.id
                                    ? workspace.state.debts.find(
                                          (d) => d.id === workflow.id,
                                      )
                                    : undefined
                            }
                        />
                    )}
                    {workflow.type === "debt" &&
                        (debt ? (
                            <DebtDetail key={debt.id} {...props} debt={debt} />
                        ) : (
                            <Empty
                                title="This record is unavailable"
                                description="Refresh your workspace or check that you’re signed in to the intended account."
                                action="Refresh"
                                onAction={() => void workspace.refresh()}
                            />
                        ))}
                    {workflow.type === "payment" && debt && (
                        <PaymentForm {...formProps} debt={debt} />
                    )}
                    {(workflow.type === "edit-debt" ||
                        workflow.type === "link") &&
                        debt && (
                            <DebtForm
                                {...formProps}
                                debt={debt}
                                link={workflow.type === "link"}
                            />
                        )}
                    {workflow.type === "bill" && bill && (
                        <BillDetail {...props} bill={bill} />
                    )}
                    {workflow.type === "goal" && group && (
                        <GoalForm {...formProps} group={group} />
                    )}
                    {workflow.type === "contribution" && group && (
                        <ContributionForm
                            {...formProps}
                            group={group}
                            goalId={workflow.goalId}
                        />
                    )}
                    {workflow.type === "invitation" && (
                        <Invitation
                            token={workflow.token}
                            workspace={workspace}
                            onAccepted={(id) =>
                                setStack([{ type: "debt", id }])
                            }
                        />
                    )}
                </Sheet>
            )}
        </SafeAreaView>
    );
}

const w = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
        paddingHorizontal: 14,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.white,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
    },
    loading: {
        minHeight: 350,
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
    },
    tabs: {
        flexDirection: "row",
        backgroundColor: colors.white,
        borderTopWidth: 1,
        borderTopColor: colors.line,
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: 6,
    },
    tab: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
        minHeight: 57,
    },
    tabIcon: {
        width: 48,
        height: 29,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 11,
    },
    activeTabIcon: { backgroundColor: colors.sage },
    tabSymbol: { fontSize: 23, color: "#7e8b84" },
    tabLabel: { fontSize: 10, color: colors.muted, fontWeight: "500" },
    notificationDot: {
        position: "absolute",
        right: 10,
        top: 9,
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: colors.red,
        borderWidth: 1,
        borderColor: colors.white,
    },
});
