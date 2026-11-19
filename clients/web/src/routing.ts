import { matchPath, useSearchParams } from "react-router";

export type Page =
    | "dashboard"
    | "tracker"
    | "groups"
    | "reminders"
    | "reports"
    | "settings"
    | "plus";

export const pagePaths: Record<Page, string> = {
    dashboard: "dashboard",
    tracker: "utang",
    groups: "groups",
    reminders: "reminders",
    reports: "reports",
    settings: "settings",
    plus: "plus",
};

export const workspaceRoutes: { path: string; page: Page }[] = [
    ...Object.entries(pagePaths).map(([page, path]) => ({
        path,
        page: page as Page,
    })),
    { path: "groups/:groupId", page: "groups" },
    { path: "utang/:debtId", page: "tracker" },
    { path: "bills/:billId", page: "groups" },
];

export function pageUrl(page: Page, demo = false, groupId?: string) {
    return `${demo ? "/demo" : ""}/${pagePaths[page]}${groupId && page === "groups" ? `/${encodeURIComponent(groupId)}` : ""}`;
}

export function usePageTab(choices: readonly string[], initial: string) {
    const [params, setParams] = useSearchParams();
    const requested = params.get("tab");
    const tab = requested && choices.includes(requested) ? requested : initial;
    function setTab(value: string) {
        setParams((current) => {
            const next = new URLSearchParams(current);
            if (value === initial) next.delete("tab");
            else next.set("tab", value);
            return next;
        });
    }
    return [tab, setTab] as const;
}

export function safeReturnTo(
    value: unknown,
    demo = false,
    fallback = pageUrl("dashboard", demo),
): string {
    if (
        typeof value !== "string" ||
        !value.startsWith("/") ||
        value.startsWith("//") ||
        /[\\\s]/.test(value)
    )
        return fallback;
    const pathname = value.split(/[?#]/)[0];
    if (!demo && /^\/invitations\/[a-f0-9]{64}$/.test(pathname)) return value;
    return workspaceRoutes.some(({ path }) =>
        matchPath(
            { path: `${demo ? "/demo" : ""}/${path}`, end: true },
            pathname,
        ),
    )
        ? value
        : fallback;
}
