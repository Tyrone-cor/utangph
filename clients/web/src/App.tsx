import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
    Link,
    NavLink,
    Navigate,
    Outlet,
    Route,
    Routes,
    useLocation,
    useNavigate,
    useParams,
} from "react-router";
import { useAuth } from "@untangph/auth/react";
import { describeError } from "@untangph/auth";
import { ApiError } from "@untangph/api-client";
import {
    AccountDebtForm,
    UnifiedReminderForm,
    deliverAccountReminder,
    changeAccountReminder,
    LinkedDebtDetail,
    ManualLinkPanel,
    DebtInvitationPage,
    PublicAccountSettings,
    useSharing,
    projectSharing,
    privateChanges,
    removeWebPush,
} from "./AccountLinking";
import { AccountAccess } from "./AccountAccess";
import { PinGate, ChangePinSettings } from "./PinSecurity";
import { Landing } from "./Landing";
import { decodeWorkspace, encodeWorkspace } from "./workspace";
import { Icon, Logo } from "./Icons";
import { Avatar, AvatarProvider } from "./Avatar";
export { Avatar } from "./Avatar";
import {
    DebtForm,
    SplitBillForm,
    GroupForm,
    PaymentForm,
    ReminderForm,
    DebtDetail,
} from "./Workflows";
import {
    Tracker,
    GroupsPage,
    RemindersPage,
    Reports,
    Settings,
    Plus,
    BillDetail,
} from "./Pages";
import {
    createDemoState,
    createEmptyState,
    formatMoney as money,
    formatDate,
    today,
    debtOutstanding,
    debtStatus,
    getSummary,
    groupSummary,
    markNotificationRead,
} from "./finance";
import type { AppState, Debt, Group } from "./finance";
import { pageUrl, safeReturnTo, workspaceRoutes } from "./routing";
import type { Page } from "./routing";
export type { Page } from "./routing";

export type Modal = {
    type:
        | "debt"
        | "split"
        | "group"
        | "payment"
        | "reminder"
        | "detail"
        | "search"
        | "bill"
        | "onboarding";
    debtId?: string;
    groupId?: string;
    billId?: string;
} | null;
export const navigation = [
    { id: "dashboard", label: "Dashboard", icon: "home" },
    { id: "tracker", label: "Utang Tracker", icon: "coins" },
    { id: "groups", label: "Group Expenses", icon: "groups" },
    { id: "reminders", label: "Reminders", icon: "bell" },
    { id: "reports", label: "Reports", icon: "chart" },
] as const;
const statusLabels: Record<string, string> = {
    unpaid: "Unpaid",
    partial: "Partially paid",
    paid: "Fully paid",
    overdue: "Overdue",
    pending: "Awaiting review",
    disputed: "Disputed",
    cancelled: "Cancelled",
};
export function Badge({ debt }: { debt: Debt }) {
    const s = debtStatus(debt);
    return (
        <span className={`badge ${s}`}>
            <i />
            {statusLabels[s]}
        </span>
    );
}
export function Empty({
    title,
    description,
    icon = "empty",
    action,
}: {
    title: string;
    description?: string;
    icon?: string;
    action?: ReactNode;
}) {
    return (
        <div className="empty-state">
            <span className="empty-icon">
                <Icon name={icon} size={28} />
            </span>
            <h3>{title}</h3>
            <p>{description}</p>
            {action}
        </div>
    );
}
export function SectionTitle({
    title,
    subtitle,
    action,
}: {
    title: string;
    subtitle?: string;
    action?: ReactNode;
}) {
    return (
        <div className="section-heading">
            <div>
                <h2>{title}</h2>
                {subtitle && <p>{subtitle}</p>}
            </div>
            {action}
        </div>
    );
}
export function PageHeading({
    eyebrow,
    title,
    description,
    action,
}: {
    eyebrow: string;
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="page-heading">
            <div>
                <div className="eyebrow">{eyebrow}</div>
                <h1>{title}</h1>
                <p>{description}</p>
            </div>
            {action}
        </div>
    );
}
export function SummaryCard({
    icon,
    type,
    label,
    amount,
    foot,
    onClick,
}: {
    icon: string;
    type: string;
    label: string;
    amount: number;
    foot: string;
    onClick?: () => void;
}) {
    const content = (
        <>
            <div className="summary-card-top">
                <span className={`summary-icon ${type}`}>
                    <Icon name={icon} size={21} />
                </span>
                <span>{label}</span>
                {onClick && (
                    <Icon
                        name="arrowUpRight"
                        size={15}
                        className="summary-link"
                    />
                )}
            </div>
            <strong>{money(amount)}</strong>
            <p>{foot}</p>
            <span className="summary-watermark">
                <Icon name={icon} size={75} />
            </span>
        </>
    );
    return onClick ? (
        <button className={`summary-card ${type}`} onClick={onClick}>
            {content}
        </button>
    ) : (
        <div className={`summary-card ${type}`}>{content}</div>
    );
}
export function ActivityTable({
    debts,
    state,
    onSelect,
}: {
    debts: Debt[];
    state: AppState;
    onSelect: (d: Debt) => void;
}) {
    return debts.length ? (
        <div className="activity-table">
            <div className="activity-table-head">
                <span>PERSON / DESCRIPTION</span>
                <span>AMOUNT</span>
                <span>STATUS</span>
                <span />
            </div>
            {debts.map((d) => (
                <button
                    className="activity-row"
                    key={d.id}
                    onClick={() => onSelect(d)}
                >
                    <span className="activity-person">
                        <Avatar name={d.person} src={d.avatar} />
                        <span>
                            <b>{d.person}</b>
                            <small>
                                {d.description}
                                {d.groupId && (
                                    <span className="inline-group">
                                        {
                                            state.groups.find(
                                                (g) => g.id === d.groupId,
                                            )?.name
                                        }
                                    </span>
                                )}
                            </small>
                        </span>
                    </span>
                    <strong
                        className={
                            d.direction === "lent"
                                ? "text-positive"
                                : "text-negative"
                        }
                    >
                        {d.direction === "lent" ? "+" : "−"}
                        {money(debtOutstanding(d))}
                    </strong>
                    <Badge debt={d} />
                    <Icon name="chevron" size={15} />
                </button>
            ))}
        </div>
    ) : (
        <Empty
            icon="coins"
            title="A fresh start. A clear balance."
            description="No records yet. Add a transaction to get started."
        />
    );
}
export function GroupCard({
    group,
    state,
    onClick,
    large = false,
}: {
    group: Group;
    state: AppState;
    onClick: () => void;
    large?: boolean;
}) {
    const g = groupSummary(state, group.id);
    return (
        <button
            className={`group-card ${large ? "large" : ""}`}
            onClick={onClick}
        >
            <div className={`group-card-image ${group.category.toLowerCase()}`}>
                {group.image ? (
                    <img src={group.image} alt="" />
                ) : (
                    <Icon name="groups" size={42} />
                )}
                <span className="group-category">{group.category}</span>
            </div>
            <div className="group-card-content">
                <h3>
                    {group.name}
                    <Icon name="arrowUpRight" size={16} />
                </h3>
                <p>
                    <Icon name="groups" size={14} />
                    {group.members.length} members
                </p>
                {large && (
                    <p className="group-description">{group.description}</p>
                )}
                <div className="group-card-balance">
                    <span>{g.net >= 0 ? "You are owed" : "You owe"}</span>
                    <strong
                        className={
                            g.net >= 0 ? "text-positive" : "text-negative"
                        }
                    >
                        {money(Math.abs(g.net))}
                    </strong>
                </div>
            </div>
        </button>
    );
}

function ModalShell({
    children,
    onClose,
    wide = false,
}: {
    children: ReactNode;
    onClose: () => void;
    wide?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null),
        close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null,
            box = ref.current;
        box?.querySelector<HTMLElement>("input,button,select")?.focus();
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") close.current();
            if (e.key === "Tab" && box) {
                const list = Array.from(
                        box.querySelectorAll<HTMLElement>(
                            "button:not(:disabled),input:not(:disabled),select,textarea,a[href]",
                        ),
                    ).filter((e) => e.offsetParent !== null),
                    first = list[0],
                    last = list[list.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last?.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener("keydown", handler);
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", handler);
            document.body.style.overflow = "";
            previous?.focus();
        };
    }, []);
    return (
        <div
            className="modal-backdrop"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={`modal ${wide ? "wide" : ""}`}
                ref={ref}
                role="dialog"
                aria-modal="true"
                aria-label="UtangPH workflow"
            >
                <button
                    className="icon-button modal-close"
                    aria-label="Close dialog"
                    onClick={onClose}
                >
                    <Icon name="close" />
                </button>
                {children}
            </div>
        </div>
    );
}

export function App() {
    const { status, pinStatus } = useAuth();
    const location = useLocation();
    if (status === "loading")
        return (
            <div className="loading-state" role="status" aria-live="polite">
                <Logo />
                <p>Restoring your session…</p>
            </div>
        );
    if (
        status === "authenticated" &&
        pinStatus !== "unlocked" &&
        location.pathname !== "/reset-password"
    )
        return <PinGate />;
    return (
        <Routes>
            <Route path="/" element={<Landing />} />
            {["login", "register", "forgot-password", "reset-password"].map(
                (path) => (
                    <Route key={path} path={path} element={<AccountRoute />} />
                ),
            )}
            <Route
                path="demo"
                element={<Navigate to="/demo/dashboard" replace />}
            />
            {workspaceRoutes.map(({ path, page }) => (
                <Route
                    key={`demo-${path}`}
                    path={`demo/${path}`}
                    element={<Workspace demo page={page} />}
                />
            ))}
            <Route element={<RequireAccount />}>
                <Route
                    path="invitations/:token"
                    element={<DebtInvitationPage />}
                />
                {workspaceRoutes.map(({ path, page }) => (
                    <Route
                        key={path}
                        path={path}
                        element={<AccountWorkspace page={page} />}
                    />
                ))}
            </Route>
            <Route path="*" element={<NotFound />} />
        </Routes>
    );
}

function RequireAccount() {
    const { status, pinStatus } = useAuth();
    const location = useLocation();
    return status === "authenticated" && pinStatus !== "unlocked" ? (
        <PinGate />
    ) : status === "authenticated" ? (
        <Outlet />
    ) : (
        <Navigate
            to="/login"
            replace
            state={{
                returnTo: location.pathname + location.search + location.hash,
            }}
        />
    );
}

function AccountRoute() {
    const { status } = useAuth();
    const location = useLocation();
    if (status === "authenticated" && location.pathname !== "/reset-password")
        return <Navigate to={safeReturnTo(location.state?.returnTo)} replace />;
    return <AccountAccess />;
}

function AccountWorkspace({ page }: { page: Page }) {
    const { user } = useAuth();
    return <Workspace key={user?.id} demo={false} page={page} />;
}

function NotFound() {
    const { status } = useAuth();
    return (
        <div className="loading-state">
            <Logo />
            <Empty
                title="Page not found"
                description="This link does not match a UtangPH page."
                action={
                    <Link
                        className="button primary"
                        to={
                            status === "authenticated"
                                ? "/dashboard"
                                : "/demo/dashboard"
                        }
                    >
                        Back to dashboard
                    </Link>
                }
            />
        </div>
    );
}

function Workspace({ demo, page }: { demo: boolean; page: Page }) {
    const { session, user } = useAuth();
    const routerNavigate = useNavigate();
    const location = useLocation();
    const { groupId: activeGroup, debtId, billId } = useParams();
    const onSignIn = () => routerNavigate("/login");
    const [storedState, setState] = useState<AppState>(() => {
        if (!demo && user)
            return createEmptyState({
                name: user.name,
                displayName:
                    user.public_display_name ||
                    user.name.split(" ")[0].slice(0, 80),
                email: user.email,
            });
        try {
            return decodeWorkspace(
                JSON.parse(localStorage.getItem("utangph.demo.v1") ?? "null"),
            );
        } catch {}
        return createDemoState();
    });
    const [dialog, setModal] = useState<Modal>(null),
        [toast, setToast] = useState(""),
        [error, setError] = useState(""),
        [busy, setBusy] = useState(false),
        [loading, setLoading] = useState(!demo),
        [notifications, setNotifications] = useState(false),
        [profileMenu, setProfileMenu] = useState(false),
        [search, setSearch] = useState(""),
        [revision, setRevision] = useState(0),
        [ready, setReady] = useState(demo),
        [day, setDay] = useState(today);
    const [sharingAvailable, setSharingAvailable] = useState(false);
    const profileAvatar =
        storedState.profile.avatar ?? (!demo ? user?.public_avatar : undefined);
    const sharing = useSharing(!demo && sharingAvailable);
    const state = demo
        ? storedState
        : projectSharing(
              storedState,
              sharing.debts,
              sharing.notices,
              user?.id ?? "",
              sharing.reminders,
          );
    const sharedDebt = sharing.debts.find(
        (d) =>
            "linked-" + d.id === (dialog?.debtId ?? debtId) ||
            Boolean(
                d.source_linked_at &&
                d.source_record_id === (dialog?.debtId ?? debtId),
            ),
    );
    const sourceDebt = sharedDebt?.source_record_id
        ? storedState.debts.find((d) => d.id === sharedDebt.source_record_id)
        : undefined;
    const sourceProposal = sharing.debts.find(
        (d) =>
            d.source_record_id === (dialog?.debtId ?? debtId) &&
            (d.status === "pending" || d.source_linked_at),
    );
    const routeModal: Modal = debtId
        ? { type: "detail", debtId }
        : billId
          ? { type: "bill", billId }
          : null;
    const modal = dialog ?? routeModal;
    const reminderPromptAttempt = useRef<string | null>(null);
    const saving = useRef(false),
        summary = getSummary(state),
        currentGroup = state.groups.find((g) => g.id === activeGroup),
        debt = state.debts.find((d) => d.id === modal?.debtId),
        bill = state.bills.find((b) => b.id === billId),
        missingRecord =
            ready &&
            !loading &&
            !sharing.loading &&
            Boolean(
                (activeGroup && !currentGroup) ||
                (debtId &&
                    !sharedDebt &&
                    !state.debts.some((d) => d.id === debtId)) ||
                (billId && !bill),
            ),
        unread = state.notifications.filter((n) => !n.read).length;
    useEffect(() => {
        setModal(null);
        setNotifications(false);
        setProfileMenu(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }, [location.key]);
    useEffect(() => {
        if (!demo) return;
        try {
            // Keep generated sample record IDs stable when a detail URL is refreshed.
            localStorage.setItem("utangph.demo.v1", JSON.stringify(state));
        } catch {
            // A later edit reports unavailable storage without changing the records.
        }
    }, [demo]);
    useEffect(() => {
        if (demo) return;
        let alive = true;
        session.api
            .request<{
                data: {
                    revision: number;
                    state: AppState | null;
                    sharing_available?: boolean;
                };
            }>("/workspace")
            .then(({ body }) => {
                if (!alive) return;
                if (
                    !body ||
                    !body.data ||
                    !Number.isSafeInteger(body.data.revision) ||
                    body.data.revision < 0 ||
                    body.data.state === undefined
                ) {
                    throw new Error("The workspace response is incomplete.");
                }
                if (body.data.state) setState(decodeWorkspace(body.data.state));
                setSharingAvailable(body.data.sharing_available === true);
                setRevision(body?.data.revision ?? 0);
                setReady(true);
                if (!body?.data.state) setModal({ type: "onboarding" });
            })
            .catch((f) => {
                if (alive && f instanceof ApiError && f.status === 401) {
                    void session.clear(
                        "Your session has expired. Please sign in again.",
                    );
                    return;
                }
                if (alive)
                    setError(
                        `${describeError(f)} Your records have not loaded. Reload to retry.`,
                    );
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [demo, session]);
    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(""), 4500);
        return () => clearTimeout(timer);
    }, [toast]);
    useEffect(() => {
        const timer = setInterval(() => setDay(today()), 60000);
        return () => clearInterval(timer);
    }, []);
    useEffect(() => {
        if (
            !ready ||
            loading ||
            saving.current ||
            state.profile.preferences?.reminders === false
        )
            return;
        const due = state.reminders.filter(
            (reminder) =>
                reminder.status === "scheduled" &&
                !reminder.serverId &&
                reminder.date <= day &&
                (!reminder.debtId ||
                    state.debts.some(
                        (debt) =>
                            debt.id === reminder.debtId &&
                            debtOutstanding(debt) > 0,
                    )),
        );
        const id = `reminders-due-${day}`;
        if (
            !due.length ||
            reminderPromptAttempt.current === id ||
            state.notifications.some((notification) => notification.id === id)
        )
            return;
        // A failed save must not be retried by the render it triggers.
        reminderPromptAttempt.current = id;
        void commit(
            {
                ...state,
                notifications: [
                    {
                        id,
                        title: "Your friendly reminders are ready",
                        message: due
                            .slice(0, 3)
                            .map(
                                (reminder) =>
                                    `${reminder.person} · ${reminder.title}`,
                            )
                            .join("\n"),
                        date: new Date().toISOString(),
                        read: false,
                        type: "reminder" as const,
                    },
                    ...state.notifications,
                ].slice(0, 200),
            },
            "",
            true,
        );
    }, [state, day, ready, loading]);
    const close = () => {
        if (!saving.current) {
            setModal(null);
            setError("");
            if (!dialog && routeModal)
                routerNavigate(
                    safeReturnTo(
                        location.state?.detailFrom,
                        demo,
                        pageUrl(debtId ? "tracker" : "groups", demo),
                    ),
                    { replace: true },
                );
        }
    };
    async function commit(
        next: AppState,
        message = "Changes saved",
        keepOpen = false,
    ) {
        if (saving.current) return false;
        if (!ready) {
            setError(
                "Load your workspace before making changes. Reload to retry.",
            );
            return false;
        }
        const privateNext = demo
            ? next
            : privateChanges(next, storedState, sharing.debts);
        saving.current = true;
        setBusy(true);
        setError("");
        try {
            let saved = privateNext;
            if (demo)
                localStorage.setItem("utangph.demo.v1", JSON.stringify(next));
            else {
                const { body } = await session.api.request<{
                    data: { revision: number; state: AppState };
                }>("/workspace", {
                    method: "PUT",
                    body: { revision, state: encodeWorkspace(privateNext) },
                });
                if (!body) throw new Error("Empty response");
                setRevision(body.data.revision);
                saved = decodeWorkspace(body.data.state);
            }
            setState(saved);
            if (!demo && saved.profile.avatar !== storedState.profile.avatar)
                void session.refresh().catch(() => {});
            setToast(message);
            if (!keepOpen) setModal(null);
            return true;
        } catch (f) {
            if (!demo && f instanceof ApiError && f.status === 401) {
                await session.clear(
                    "Your session has expired. Please sign in again.",
                );
                return false;
            }
            setError(
                demo
                    ? "Your browser could not save these changes. Free up storage and try again."
                    : describeError(f),
            );
            return false;
        } finally {
            saving.current = false;
            setBusy(false);
        }
    }
    async function refreshProfileWorkspace() {
        const { body } = await session.api.request<{
            data: { revision: number; state: unknown };
        }>("/workspace");
        if (!body || !Number.isSafeInteger(body.data.revision))
            throw new Error(
                "The workspace response is incomplete. Reload before saving again.",
            );
        if (body.data.state) setState(decodeWorkspace(body.data.state));
        setRevision(body.data.revision);
    }
    async function readNotifications(id?: string) {
        try {
            const ids = sharing.notices
                .filter((n) => !n.read_at && (!id || "account-" + n.id === id))
                .map((n) => n.id);
            if (ids.length) await sharing.read(ids);
            if (!id || !id.startsWith("account-"))
                await commit(
                    markNotificationRead(state, id),
                    id
                        ? "Notification read"
                        : "All notifications marked as read",
                    true,
                );
        } catch (failure) {
            setError(describeError(failure));
        }
    }
    function navigate(next: Page, groupId?: string) {
        routerNavigate(pageUrl(next, demo, groupId));
    }
    function selectDebt(d: Debt) {
        open({ type: "detail", debtId: d.id });
        setNotifications(false);
    }
    async function logout() {
        try {
            if (user) await removeWebPush(session.api, user.id);
            await session.logout();
            routerNavigate("/login", { replace: true });
        } catch (f) {
            setError(describeError(f));
        }
    }
    const title =
        currentGroup?.name ??
        navigation.find((n) => n.id === page)?.label ??
        (page === "settings" ? "Account settings" : "UtangPH Plus");
    useEffect(() => {
        document.title = `${title} · UtangPH`;
    }, [title]);
    const props = {
        state: { ...state, debts: state.debts.filter((d) => !d.shared) },
        onSave: (next: AppState, message: string) => void commit(next, message),
        onClose: close,
    };
    const goPayment = () => {
        const d = state.debts.find((d) => debtOutstanding(d) > 0);
        if (d) setModal({ type: "payment", debtId: d.id });
        else navigate("tracker");
    };
    const open = (m: Modal) => {
        setError("");
        if (m?.type === "detail" || m?.type === "bill") {
            setModal(null);
            routerNavigate(
                `${demo ? "/demo" : ""}/${m.type === "detail" ? "utang" : "bills"}/${encodeURIComponent(m.type === "detail" ? m.debtId! : m.billId!)}`,
                { state: { detailFrom: location.pathname + location.search } },
            );
            return;
        }
        setModal(m);
    };
    const content = (
        <div className="app-shell">
            <aside className="sidebar">
                <button
                    className="brand-button"
                    onClick={() => navigate("dashboard")}
                    aria-label="UtangPH dashboard"
                >
                    <Logo />
                </button>
                <p className="sidebar-caption">A little more peace of mind.</p>
                <div className="nav-label">WORKSPACE</div>
                <nav aria-label="Main navigation">
                    {navigation.map((n) => (
                        <NavLink
                            className={() =>
                                `nav-item ${page === n.id ? "active" : ""}`
                            }
                            key={n.id}
                            to={pageUrl(n.id, demo)}
                        >
                            <Icon name={n.icon} />
                            <span>{n.label}</span>
                            {n.id === "reminders" &&
                                state.reminders.filter(
                                    (r) => r.status === "scheduled",
                                ).length > 0 && (
                                    <span className="nav-count">
                                        {
                                            state.reminders.filter(
                                                (r) => r.status === "scheduled",
                                            ).length
                                        }
                                    </span>
                                )}
                            {page === n.id && <i className="active-dot" />}
                        </NavLink>
                    ))}
                </nav>
                <div className="sidebar-groups">
                    <div className="nav-label">
                        YOUR GROUPS
                        <button
                            className="icon-button"
                            aria-label="Create a group"
                            onClick={() => open({ type: "group" })}
                        >
                            <Icon name="plus" size={15} />
                        </button>
                    </div>
                    {state.groups.slice(0, 5).map((g) => (
                        <NavLink
                            className={`sidebar-group ${g.id === activeGroup ? "selected" : ""}`}
                            key={g.id}
                            to={pageUrl("groups", demo, g.id)}
                        >
                            <span
                                className={`group-mini ${g.category.toLowerCase()}`}
                            >
                                <Icon
                                    name={
                                        g.category === "Travel"
                                            ? "beach"
                                            : g.category === "Home"
                                              ? "house"
                                              : "book"
                                    }
                                    size={16}
                                />
                            </span>
                            <span>{g.name}</span>
                        </NavLink>
                    ))}
                    <button
                        className="create-group-link"
                        onClick={() => open({ type: "group" })}
                    >
                        <Icon name="plus" size={17} /> Create a group
                    </button>
                </div>
                <div className="sidebar-bottom">
                    <div className="upgrade-card">
                        <span className="plus-label">
                            <Icon name="sparkles" size={14} /> A LITTLE EXTRA
                        </span>
                        <h3>More clarity. Less hassle.</h3>
                        <p>
                            Make room for more with
                            <br />
                            UtangPH <b>Plus.</b>
                        </p>
                        <button onClick={() => navigate("plus")}>
                            Explore Plus <Icon name="arrow" size={15} />
                        </button>
                    </div>
                    <button
                        className="sidebar-help"
                        onClick={() => navigate("settings")}
                    >
                        <Icon name="help" size={17} /> Help & account settings
                        <Icon name="chevron" size={13} />
                    </button>
                    <div className="made-with">
                        Made for the way we share. <span>🇵🇭</span>
                    </div>
                </div>
            </aside>
            <div className="workspace">
                <header className="topbar">
                    <div className="breadcrumb">
                        <Icon name="home" size={16} />
                        <span>/</span>
                        <span>{title}</span>
                        <span className="mobile-brand">
                            <Logo />
                        </span>
                    </div>
                    <div className="topbar-actions">
                        {demo && (
                            <button className="demo-pill" onClick={onSignIn}>
                                <i />
                                <span className="demo-text">
                                    Demo workspace
                                </span>
                                <span className="demo-short">Demo</span>
                                <Icon name="chevron" size={12} />
                            </button>
                        )}
                        <button
                            className="icon-button"
                            aria-label="Search everything"
                            onClick={() => {
                                setSearch("");
                                open({ type: "search" });
                            }}
                        >
                            <Icon name="search" />
                        </button>
                        <div className="popover-anchor">
                            <button
                                className="icon-button notification-button"
                                aria-label={`Notifications, ${unread} unread`}
                                onClick={() => {
                                    setNotifications(!notifications);
                                    setProfileMenu(false);
                                }}
                            >
                                <Icon name="bell" />
                                {unread > 0 && <i className="unread-dot" />}
                            </button>
                            {notifications && (
                                <div className="notification-popover">
                                    <SectionTitle
                                        title="Notifications"
                                        action={
                                            <button
                                                className="text-button"
                                                onClick={() =>
                                                    void readNotifications()
                                                }
                                            >
                                                Mark all read
                                            </button>
                                        }
                                    />
                                    {state.notifications.length ? (
                                        state.notifications.map((n) => (
                                            <button
                                                className={`notification-row ${n.read ? "" : "unread"}`}
                                                key={n.id}
                                                onClick={() => {
                                                    void readNotifications(
                                                        n.id,
                                                    );
                                                    if (n.debtId)
                                                        open({
                                                            type: "detail",
                                                            debtId: n.debtId,
                                                        });
                                                    if (n.groupId)
                                                        navigate(
                                                            "groups",
                                                            n.groupId,
                                                        );
                                                }}
                                            >
                                                <span className="action-icon">
                                                    <Icon
                                                        name={
                                                            n.type === "payment"
                                                                ? "wallet"
                                                                : n.type ===
                                                                    "group"
                                                                  ? "groups"
                                                                  : "bell"
                                                        }
                                                    />
                                                </span>
                                                <span>
                                                    <b>{n.title}</b>
                                                    <p>{n.message}</p>
                                                    {n.context && (
                                                        <p>{n.context}</p>
                                                    )}
                                                    <small>
                                                        {formatDate(n.date)}
                                                    </small>
                                                </span>
                                            </button>
                                        ))
                                    ) : (
                                        <Empty
                                            title="All caught up"
                                            description="Your updates will appear here."
                                            icon="bell"
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                        <span className="topbar-divider" />
                        <div className="popover-anchor">
                            <button
                                className="profile-button"
                                aria-label="Open profile menu"
                                onClick={() => {
                                    setProfileMenu(!profileMenu);
                                    setNotifications(false);
                                }}
                            >
                                <Avatar
                                    name={state.profile.displayName}
                                    src={profileAvatar}
                                    small
                                />
                                <span>
                                    <b>
                                        {state.profile.displayName ||
                                            "Your account"}
                                    </b>
                                    <small>
                                        {demo
                                            ? "Personal workspace"
                                            : "Free account"}
                                    </small>
                                </span>
                                <Icon name="chevronDown" size={14} />
                            </button>
                            {profileMenu && (
                                <div className="profile-popover">
                                    <button
                                        onClick={() => navigate("settings")}
                                    >
                                        <Icon name="user" size={17} /> Profile &
                                        settings
                                    </button>
                                    <button onClick={() => navigate("reports")}>
                                        <Icon name="chart" size={17} /> Reports
                                    </button>
                                    <button onClick={() => navigate("plus")}>
                                        <Icon name="crown" size={17} /> UtangPH
                                        Plus
                                    </button>
                                    <button
                                        onClick={() =>
                                            demo ? onSignIn() : void logout()
                                        }
                                    >
                                        <Icon name="logout" size={17} />
                                        {demo
                                            ? "Sign in / Create account"
                                            : "Sign out"}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </header>
                <main className="main-content">
                    {sharing.error && (
                        <div className="notice error" role="alert">
                            {sharing.error}
                            <button
                                className="text-button"
                                onClick={() => void sharing.refresh()}
                            >
                                Refresh shared ledger
                            </button>
                        </div>
                    )}
                    {error && (
                        <div className="notice error" role="alert">
                            {error}
                            <button
                                className="icon-button"
                                aria-label="Dismiss error"
                                onClick={() => setError("")}
                            >
                                <Icon name="close" size={15} />
                            </button>
                        </div>
                    )}
                    {loading || sharing.loading ? (
                        <div className="loading-state" role="status">
                            <Logo compact />
                            <p>Getting your workspace ready…</p>
                        </div>
                    ) : missingRecord ? (
                        <Empty
                            title="Record not found"
                            description="This record is unavailable in your workspace. Check the link or return to the list."
                            action={
                                <Link
                                    className="button primary"
                                    to={pageUrl(
                                        debtId ? "tracker" : "groups",
                                        demo,
                                    )}
                                >
                                    Back to{" "}
                                    {debtId ? "utang tracker" : "groups"}
                                </Link>
                            }
                        />
                    ) : (
                        <>
                            {page === "dashboard" && (
                                <>
                                    <div className="page-heading">
                                        <div>
                                            <div className="eyebrow">
                                                A CLEARER PICTURE, A LIGHTER
                                                MIND
                                            </div>
                                            <h1>
                                                {greeting()},{" "}
                                                {state.profile.displayName ||
                                                    "friend"}
                                                !{" "}
                                                {/* <span className="wave">👋</span> */}
                                            </h1>
                                            <p>
                                                Here’s your utang and group
                                                expense overview.
                                            </p>
                                        </div>
                                        <span className="date-display">
                                            <Icon name="calendar" size={15} />
                                            {new Intl.DateTimeFormat("en-PH", {
                                                timeZone: "Asia/Manila",
                                                weekday: "short",
                                                month: "short",
                                                day: "numeric",
                                                year: "numeric",
                                            }).format(new Date())}
                                        </span>
                                    </div>
                                    <div className="overview-grid">
                                        <SummaryCard
                                            icon="down"
                                            type="positive"
                                            label="Friends owe you"
                                            amount={summary.receivable}
                                            foot={`Across ${summary.peopleOwe} people`}
                                            onClick={() => navigate("tracker")}
                                        />
                                        <SummaryCard
                                            icon="up"
                                            type="negative"
                                            label="You owe"
                                            amount={summary.payable}
                                            foot={`Across ${summary.peopleOwed} people`}
                                            onClick={() => navigate("tracker")}
                                        />
                                        <SummaryCard
                                            icon="groups"
                                            type="teal"
                                            label="Group expenses"
                                            amount={summary.groupExpenses}
                                            foot={`Total shared in ${summary.groupCount} groups`}
                                            onClick={() => navigate("groups")}
                                        />
                                    </div>
                                    <div className="net-balance">
                                        <span className="net-icon">
                                            <Icon name="wallet" size={24} />
                                        </span>
                                        <div>
                                            <span>
                                                Your net balance{" "}
                                                <span title="Receivables minus payables. Group debts counted once.">
                                                    <Icon
                                                        name="info"
                                                        size={13}
                                                    />
                                                </span>
                                            </span>
                                            <strong>
                                                {summary.net >= 0 ? "+" : "−"}
                                                {money(Math.abs(summary.net))}
                                            </strong>
                                        </div>
                                        <div className="net-explanation">
                                            <span className="net-check">
                                                <Icon name="check" size={12} />
                                            </span>
                                            {summary.net >= 0
                                                ? "You’re owed more than you owe."
                                                : "Your payables exceed your receivables."}
                                            <small>
                                                A little clarity goes a long
                                                way.
                                            </small>
                                        </div>
                                        <span className="net-decoration">
                                            <Icon name="leaf" size={78} />
                                        </span>
                                    </div>
                                    <div className="dashboard-middle">
                                        <section>
                                            <SectionTitle
                                                title="Recent activity"
                                                subtitle="Your latest shared moments, all accounted for."
                                                action={
                                                    <button
                                                        className="text-button"
                                                        onClick={() =>
                                                            navigate("tracker")
                                                        }
                                                    >
                                                        View all activity
                                                        <Icon
                                                            name="arrow"
                                                            size={15}
                                                        />
                                                    </button>
                                                }
                                            />
                                            <ActivityTable
                                                debts={recentActivity(state)}
                                                state={state}
                                                onSelect={(d) =>
                                                    d.person ===
                                                        state.groups.find(
                                                            (g) =>
                                                                g.id ===
                                                                d.groupId,
                                                        )?.name && d.billId
                                                        ? open({
                                                              type: "bill",
                                                              billId: d.billId,
                                                          })
                                                        : selectDebt(d)
                                                }
                                            />
                                        </section>
                                        <section className="quick-section">
                                            <SectionTitle
                                                title="Quick actions"
                                                subtitle="Good things start with a little action."
                                            />
                                            <div className="quick-actions">
                                                {[
                                                    {
                                                        type: "debt",
                                                        icon: "plus",
                                                        title: "Add utang",
                                                        sub: "Lend or borrow money",
                                                    },
                                                    {
                                                        type: "split",
                                                        icon: "split",
                                                        title: "Split a bill",
                                                        sub: "Share expenses, fairly",
                                                    },
                                                    {
                                                        type: "group",
                                                        icon: "groups",
                                                        title: "Create a group",
                                                        sub: "For your people, your plans",
                                                    },
                                                    {
                                                        type: "payment",
                                                        icon: "qr",
                                                        title: "Settle up",
                                                        sub: "GCash, Maya, or your way",
                                                    },
                                                ].map((a) => (
                                                    <button
                                                        key={a.type}
                                                        onClick={() =>
                                                            a.type === "payment"
                                                                ? goPayment()
                                                                : open({
                                                                      type: a.type as
                                                                          | "debt"
                                                                          | "split"
                                                                          | "group",
                                                                  })
                                                        }
                                                    >
                                                        <span className="action-icon">
                                                            <Icon
                                                                name={a.icon}
                                                                size={21}
                                                            />
                                                        </span>
                                                        <span>
                                                            <b>{a.title}</b>
                                                            <small>
                                                                {a.sub}
                                                            </small>
                                                        </span>
                                                        <Icon
                                                            name="chevron"
                                                            size={14}
                                                        />
                                                    </button>
                                                ))}
                                            </div>
                                        </section>
                                    </div>
                                    <section className="groups-section">
                                        <SectionTitle
                                            title="Your groups"
                                            subtitle="Life’s better shared. So are the expenses."
                                            action={
                                                <button
                                                    className="text-button"
                                                    onClick={() =>
                                                        navigate("groups")
                                                    }
                                                >
                                                    View all groups
                                                    <Icon
                                                        name="arrow"
                                                        size={15}
                                                    />
                                                </button>
                                            }
                                        />
                                        <div className="group-grid">
                                            {state.groups.length ? (
                                                state.groups
                                                    .slice(0, 3)
                                                    .map((g) => (
                                                        <GroupCard
                                                            key={g.id}
                                                            group={g}
                                                            state={state}
                                                            onClick={() =>
                                                                navigate(
                                                                    "groups",
                                                                    g.id,
                                                                )
                                                            }
                                                        />
                                                    ))
                                            ) : (
                                                <Empty
                                                    title="Make room for your people"
                                                    description="Create a group for your next shared adventure."
                                                    icon="groups"
                                                    action={
                                                        <button
                                                            className="button primary"
                                                            onClick={() =>
                                                                open({
                                                                    type: "group",
                                                                })
                                                            }
                                                        >
                                                            Create a group
                                                        </button>
                                                    }
                                                />
                                            )}
                                        </div>
                                    </section>
                                    <div className="dashboard-footer">
                                        <span>
                                            <Icon name="shield" size={14} />{" "}
                                            Your records. Your peace of mind.
                                        </span>
                                        <span>
                                            Split bills. Track utang.{" "}
                                            <b>Walang limutan.</b>
                                        </span>
                                    </div>
                                </>
                            )}
                            {page === "tracker" && (
                                <Tracker
                                    state={state}
                                    onSelect={selectDebt}
                                    open={open}
                                />
                            )}
                            {page === "groups" && (
                                <GroupsPage
                                    state={state}
                                    profileAvatar={profileAvatar}
                                    group={currentGroup}
                                    onSelect={selectDebt}
                                    open={open}
                                    onNavigate={(id) => navigate("groups", id)}
                                    onSave={(s, m) => void commit(s, m)}
                                />
                            )}
                            {page === "reminders" && (
                                <RemindersPage
                                    state={state}
                                    open={open}
                                    onSave={(s, m) => commit(s, m)}
                                    changeAccount={(reminder, change) =>
                                        changeAccountReminder(
                                            sharing,
                                            reminder,
                                            change,
                                        )
                                    }
                                    sendAccount={
                                        sharingAvailable &&
                                        !sharing.loading &&
                                        !sharing.error
                                            ? (reminder) =>
                                                  deliverAccountReminder(
                                                      sharing,
                                                      reminder,
                                                  )
                                            : undefined
                                    }
                                />
                            )}
                            {page === "reports" && (
                                <Reports state={state} onSelect={selectDebt} />
                            )}
                            {page === "settings" && (
                                <Settings
                                    state={state}
                                    profileAvatar={profileAvatar}
                                    demo={demo}
                                    onSave={(s, m) => void commit(s, m)}
                                    onSignIn={onSignIn}
                                    onLogout={logout}
                                    onReset={async () => {
                                        try {
                                            const r =
                                                await session.api.auth.forgotPassword(
                                                    user!.email,
                                                );
                                            setToast(r.message);
                                        } catch (f) {
                                            setError(describeError(f));
                                        }
                                    }}
                                />
                            )}
                            {page === "settings" && sharingAvailable && (
                                <ChangePinSettings />
                            )}
                            {page === "settings" && sharingAvailable && (
                                <PublicAccountSettings
                                    onSaved={refreshProfileWorkspace}
                                />
                            )}
                            {page === "plus" && (
                                <Plus onBack={() => navigate("dashboard")} />
                            )}
                        </>
                    )}
                </main>
                <nav
                    className="mobile-bottom-nav"
                    aria-label="Mobile navigation"
                >
                    {navigation.slice(0, 4).map((n) => (
                        <NavLink
                            className={() => (page === n.id ? "active" : "")}
                            key={n.id}
                            to={pageUrl(n.id, demo)}
                        >
                            <Icon name={n.icon} size={21} />
                            <span>
                                {n.id === "dashboard"
                                    ? "Home"
                                    : n.id === "tracker"
                                      ? "Utang"
                                      : n.id === "groups"
                                        ? "Groups"
                                        : "Reminders"}
                            </span>
                        </NavLink>
                    ))}
                    <button onClick={() => navigate("settings")}>
                        <Avatar
                            name={
                                state.profile.displayName || state.profile.name
                            }
                            src={profileAvatar}
                            small
                        />
                        <span>Profile</span>
                    </button>
                </nav>
            </div>
            {toast && (
                <div className="toast" role="status">
                    <span>
                        <Icon name="check" size={16} />
                    </span>
                    {toast}
                    <button
                        className="icon-button"
                        aria-label="Dismiss message"
                        onClick={() => setToast("")}
                    >
                        <Icon name="close" size={14} />
                    </button>
                </div>
            )}
            {modal && ready && !loading && !missingRecord && (
                <ModalShell onClose={close} wide={modal.type === "split"}>
                    {error && (
                        <p className="notice error" role="alert">
                            {error}
                        </p>
                    )}
                    {busy && (
                        <div className="saving-overlay" role="status">
                            Saving your changes…
                        </div>
                    )}
                    {modal.type === "debt" &&
                        (sharingAvailable && !debt ? (
                            <AccountDebtForm {...props} sharing={sharing} />
                        ) : (
                            <DebtForm {...props} debt={debt} />
                        ))}
                    {modal.type === "split" && (
                        <SplitBillForm
                            {...props}
                            initialGroupId={modal.groupId}
                        />
                    )}
                    {modal.type === "group" && <GroupForm {...props} />}
                    {modal.type === "payment" && sharedDebt && (
                        <LinkedDebtDetail
                            debt={sharedDebt}
                            sharing={sharing}
                            sourceHistory={sourceDebt}
                            onRemind={() =>
                                open({
                                    type: "reminder",
                                    debtId: "linked-" + sharedDebt.id,
                                })
                            }
                        />
                    )}
                    {modal.type === "payment" && debt && !sharedDebt && (
                        <PaymentForm {...props} debt={debt} />
                    )}
                    {modal.type === "reminder" &&
                        (sharingAvailable ? (
                            <UnifiedReminderForm
                                {...props}
                                state={state}
                                debt={debt}
                                sharing={sharing}
                            />
                        ) : (
                            <ReminderForm {...props} debt={debt} />
                        ))}
                    {modal.type === "detail" && sharedDebt && (
                        <LinkedDebtDetail
                            debt={sharedDebt}
                            sharing={sharing}
                            sourceHistory={sourceDebt}
                            onRemind={() =>
                                open({
                                    type: "reminder",
                                    debtId: "linked-" + sharedDebt.id,
                                })
                            }
                        />
                    )}
                    {modal.type === "detail" && debt && !sharedDebt && (
                        <ManualLinkPanel
                            debt={debt}
                            sharing={sharing}
                            enabled={sharingAvailable && !sourceProposal}
                        >
                            {sourceProposal && (
                                <p className="info-note">
                                    This source is reserved for a shared
                                    proposal.{" "}
                                    <Link
                                        to={
                                            "/utang/linked-" + sourceProposal.id
                                        }
                                    >
                                        Review the shared record
                                    </Link>
                                </p>
                            )}
                            <DebtDetail
                                readOnly={Boolean(sourceProposal)}
                                {...props}
                                debt={debt}
                                onEdit={(d) =>
                                    open({ type: "debt", debtId: d.id })
                                }
                                onPay={(d) =>
                                    open({ type: "payment", debtId: d.id })
                                }
                                onRemind={(d) =>
                                    open({ type: "reminder", debtId: d.id })
                                }
                            />
                        </ManualLinkPanel>
                    )}
                    {modal.type === "bill" && bill && (
                        <BillDetail
                            bill={bill}
                            state={state}
                            onSelect={selectDebt}
                        />
                    )}
                    {modal.type === "search" && (
                        <>
                            <div className="modal-heading">
                                <span className="action-icon">
                                    <Icon name="search" />
                                </span>
                                <h2>Find a little clarity.</h2>
                                <p>
                                    Search people, expenses, payments, and
                                    groups.
                                </p>
                            </div>
                            <label className="search-field">
                                <Icon name="search" />
                                <input
                                    autoFocus
                                    aria-label="Global search"
                                    placeholder="A name, group, or expense…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                            </label>
                            <div className="search-results">
                                {search.trim() ? (
                                    <>
                                        {state.groups
                                            .filter((g) =>
                                                `${g.name} ${g.members.join(" ")}`
                                                    .toLowerCase()
                                                    .includes(
                                                        search.toLowerCase(),
                                                    ),
                                            )
                                            .map((g) => (
                                                <button
                                                    className="search-result"
                                                    key={g.id}
                                                    onClick={() => {
                                                        navigate(
                                                            "groups",
                                                            g.id,
                                                        );
                                                        setModal(null);
                                                    }}
                                                >
                                                    <span className="action-icon">
                                                        <Icon name="groups" />
                                                    </span>
                                                    <span>
                                                        <b>{g.name}</b>
                                                        <small>
                                                            Group ·{" "}
                                                            {g.members.length}{" "}
                                                            members
                                                        </small>
                                                    </span>
                                                    <Icon
                                                        name="chevron"
                                                        size={15}
                                                    />
                                                </button>
                                            ))}
                                        {state.debts
                                            .filter((d) =>
                                                `${d.person} ${d.description} ${d.notes ?? ""} ${d.payments.map((p) => `${p.method} ${p.reference ?? ""}`).join(" ")}`
                                                    .toLowerCase()
                                                    .includes(
                                                        search.toLowerCase(),
                                                    ),
                                            )
                                            .map((d) => (
                                                <button
                                                    className="search-result"
                                                    key={d.id}
                                                    onClick={() =>
                                                        selectDebt(d)
                                                    }
                                                >
                                                    <Avatar
                                                        name={d.person}
                                                        src={d.avatar}
                                                    />
                                                    <span>
                                                        <b>{d.person}</b>
                                                        <small>
                                                            {d.description}
                                                        </small>
                                                    </span>
                                                    <strong>
                                                        {money(
                                                            debtOutstanding(d),
                                                        )}
                                                    </strong>
                                                </button>
                                            ))}
                                        <p className="search-hint">
                                            Showing matching private records.
                                        </p>
                                    </>
                                ) : (
                                    <p className="search-hint">
                                        Your records, one quick search away.
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                    {modal.type === "onboarding" && (
                        <div className="onboarding">
                            <Logo />
                            <span className="eyebrow">
                                WELCOME TO A LITTLE MORE CLARITY
                            </span>
                            <h2>
                                Your people. Your plans.
                                <br />
                                All accounted for.
                            </h2>
                            <p>
                                Your workspace starts with a clean slate. Where
                                would you like to begin?
                            </p>
                            {[
                                {
                                    type: "debt",
                                    icon: "coins",
                                    title: "Add your first utang",
                                    sub: "Keep track of money lent or borrowed.",
                                },
                                {
                                    type: "split",
                                    icon: "split",
                                    title: "Split a bill",
                                    sub: "Fair shares, down to the last centavo.",
                                },
                                {
                                    type: "group",
                                    icon: "groups",
                                    title: "Bring your people together",
                                    sub: "A home for shared expenses and goals.",
                                },
                            ].map((a) => (
                                <button
                                    className="onboarding-action"
                                    key={a.type}
                                    onClick={() =>
                                        open({
                                            type: a.type as
                                                "debt" | "split" | "group",
                                        })
                                    }
                                >
                                    <span className="action-icon">
                                        <Icon name={a.icon} />
                                    </span>
                                    <span>
                                        <b>{a.title}</b>
                                        <small>{a.sub}</small>
                                    </span>
                                    <Icon name="chevron" size={16} />
                                </button>
                            ))}
                            <button
                                className="text-button"
                                onClick={() =>
                                    void commit(
                                        state,
                                        "Your workspace is ready.",
                                    )
                                }
                            >
                                I’ll explore on my own
                                <Icon name="arrow" size={15} />
                            </button>
                        </div>
                    )}
                </ModalShell>
            )}
        </div>
    );
    return (
        <AvatarProvider
            userId={demo ? undefined : user?.id}
            profile={{ ...state.profile, avatar: profileAvatar ?? undefined }}
        >
            {content}
        </AvatarProvider>
    );
}
function greeting() {
    const h = Number(
        new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Manila",
            hour: "numeric",
            hourCycle: "h23",
        }).format(new Date()),
    );
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function recentActivity(state: AppState): Debt[] {
    const rows: Debt[] = [];
    const grouped = new Set<string>();
    for (const debt of state.debts.filter((d) => !d.archived)) {
        const related = debt.billId
            ? state.debts.filter((d) => d.billId === debt.billId && !d.archived)
            : [];
        if (related.length > 1 && debt.groupId) {
            if (grouped.has(debt.billId!)) continue;
            grouped.add(debt.billId!);
            const active = related.filter(
                (record) => record.status !== "cancelled",
            );
            const records = active.length ? active : related;
            rows.push({
                ...records[0],
                person:
                    state.groups.find((g) => g.id === debt.groupId)?.name ??
                    debt.person,
                amount: records.reduce((n, d) => n + d.amount, 0),
                payments: records.flatMap((d) => d.payments),
            });
        } else rows.push(debt);
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
}
