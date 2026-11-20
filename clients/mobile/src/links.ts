export type AppLink =
    | { type: "debt"; id: string }
    | { type: "invitation"; token: string }
    | { type: "reset"; token: string; email: string };

// Links select local screens; their host is never used for an authenticated API request.
export function parseAppLink(value: string): AppLink | null {
    try {
        const url = new URL(value);
        if (!["untangph:", "https:", "http:"].includes(url.protocol))
            return null;
        const path =
            url.protocol === "untangph:"
                ? `/${url.hostname}${url.pathname}`
                : url.pathname;
        const debt = path.match(
            /^\/utang\/linked-([0-9A-HJKMNP-TV-Z]{26})\/?$/i,
        );
        if (debt) return { type: "debt", id: `linked-${debt[1]}` };
        const invitation = path.match(/^\/invitations\/([a-f0-9]{64})\/?$/i);
        if (invitation) return { type: "invitation", token: invitation[1] };
        if (path === "/reset-password" || path === "/reset-password/") {
            const token = url.searchParams.get("token"),
                email = url.searchParams.get("email");
            if (
                token &&
                token.length <= 512 &&
                email &&
                email.length <= 255 &&
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            )
                return { type: "reset", token, email };
        }
    } catch {
        /* Ignore malformed links without exposing their tokens. */
    }
    return null;
}
