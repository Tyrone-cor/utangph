// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "@untangph/auth/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { App } from "../src/App";
import { createEmptyState } from "../src/finance";
import { decodeWorkspace, encodeWorkspace } from "../src/workspace";
import type { SharedDebt } from "../src/AccountLinking";

const savedPhoto = "data:image/png;base64,cGhvdG8=";
const otherPhoto = "data:image/png;base64,b3RoZXI=";
const user = {
    id: "owner-id",
    name: "Profile Owner",
    username: "profile_owner",
    public_avatar: null,
    email: "owner@example.test",
    has_pin: true,
    email_verified_at: "2026-11-01T00:00:00Z",
    created_at: null,
    updated_at: null,
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, "", "/dashboard");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

async function mount(
    role: "creditor" | "debtor",
    avatar: string | null = null,
) {
    const self = {
        id: user.id,
        display_name: user.name,
        avatar: null,
    };
    const other = {
        id: "other-id",
        display_name: "Other Person",
        ...{ username: "legacy_private_handle" },
        avatar,
    };
    const debt: SharedDebt = {
        id: "shared-debt",
        creator_id: user.id,
        creditor: role === "creditor" ? self : other,
        debtor: role === "debtor" ? self : other,
        description: "Load",
        amount: 10000,
        outstanding: 10000,
        status: "acknowledged",
        date: "2026-11-15",
        due_date: null,
        acknowledged_at: "2026-11-15T00:00:00Z",
        source_record_id: null,
        source_linked_at: null,
        payments: [],
        created_at: "2026-11-15T00:00:00Z",
        updated_at: "2026-11-15T00:00:00Z",
    };
    let state = createEmptyState({
        name: user.name,
        displayName: "Owner",
        email: user.email,
        avatar: savedPhoto,
    });
    state.reminders = [
        {
            id: "shared-reminder",
            person: "Other Person",
            title: "Load follow-up",
            date: "2099-01-01",
            status: "scheduled",
            channel: "in-app",
            account: {
                recipientId: other.id,
                sharedDebtId: debt.id,
                requestId: "reminder-request",
            },
        },
    ];
    const fetcher = vi.fn<typeof fetch>(async (input, options) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/workspace")) {
            if (options?.method === "PUT") {
                const body = JSON.parse(String(options.body));
                state = decodeWorkspace(body.state);
                return Response.json({
                    data: { revision: body.revision + 1, state: body.state },
                });
            }
            return Response.json({
                data: {
                    revision: 1,
                    state: encodeWorkspace(state),
                    sharing_available: true,
                },
            });
        }
        if (path.endsWith("/debts")) return Response.json([debt]);
        if (path.endsWith("/reminders")) return Response.json([]);
        if (path.endsWith("/notifications")) return Response.json([]);
        return Response.json({
            data: user,
            meta: { token: "token", expires_at: null },
        });
    });
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        pinTransport(fetcher),
    );
    await session.restore();
    await session.login({
        email: user.email,
        password: "password",
        device_name: "test",
    });
    await unlockFixture(session);
    const view = render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
    await screen.findByRole("heading", { name: /Owner/ });
    return { ...view, debt, fetcher };
}

it.each(["creditor", "debtor"] as const)(
    "shows the saved workspace photo on the signed-in %s card when its API avatar is null",
    async (role) => {
        const { container, debt } = await mount(role);
        expect(
            container.querySelector(".profile-button img")?.getAttribute("src"),
        ).toBe(savedPhoto);
        const activity = await screen.findByRole("button", {
            name: /Other Person.*Load/,
        });
        expect(activity.querySelector("img")).toBeNull();
        fireEvent.click(activity);
        const dialog = await screen.findByRole("dialog");
        const cards = dialog.querySelectorAll(".account-identity");
        const ownCard = cards[role === "creditor" ? 0 : 1];
        const otherCard = cards[role === "creditor" ? 1 : 0];
        expect(ownCard.querySelector("img")?.getAttribute("src")).toBe(
            savedPhoto,
        );
        expect(otherCard.querySelector("img")).toBeNull();
        expect(otherCard.textContent).toContain("Other Person");
        expect(otherCard.textContent).not.toContain("@");
        expect(document.body.textContent).not.toContain(
            "legacy_private_handle",
        );
        expect(debt[role].avatar).toBeNull();
    },
);

it("keeps the other account's actual photo in recent activity and debt details", async () => {
    const { debt } = await mount("creditor", otherPhoto);
    const activity = await screen.findByRole("button", {
        name: /Other Person.*Load/,
    });
    expect(activity.querySelector("img")?.getAttribute("src")).toBe(otherPhoto);
    fireEvent.click(activity);
    const cards = (await screen.findByRole("dialog")).querySelectorAll(
        ".account-identity",
    );
    expect(cards[0].querySelector("img")?.getAttribute("src")).toBe(savedPhoto);
    expect(cards[1].querySelector("img")?.getAttribute("src")).toBe(otherPhoto);
    expect(debt.debtor.avatar).toBe(otherPhoto);
});

it("displays the registered recipient's photo on a reminder without a private debt ID", async () => {
    const { container } = await mount("creditor", otherPhoto);
    fireEvent.click(
        within(
            screen.getByRole("navigation", { name: "Main navigation" }),
        ).getByRole("link", { name: /^Reminders/ }),
    );
    await screen.findByRole("heading", { name: "Other Person" });
    expect(
        container.querySelector(".reminder-card img")?.getAttribute("src"),
    ).toBe(otherPhoto);
});

it("refreshes the shared identity photo after a profile edit through the workspace save", async () => {
    const { container, debt, fetcher } = await mount("creditor");
    fireEvent.click(
        within(
            screen.getByRole("navigation", { name: "Mobile navigation" }),
        ).getByRole("button", { name: "Profile" }),
    );
    const file = await screen.findByLabelText(/Change photo/);
    fireEvent.change(file, {
        target: {
            files: [
                new File(["replacement"], "replacement.png", {
                    type: "image/png",
                }),
            ],
        },
    });
    const replacement = "data:image/png;base64,cmVwbGFjZW1lbnQ=";
    await waitFor(() =>
        expect(
            container
                .querySelector(".profile-avatar-edit img")
                ?.getAttribute("src"),
        ).toBe(replacement),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByText("Profile saved");
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    fireEvent.click(
        await screen.findByRole("button", { name: /Other Person.*Load/ }),
    );
    expect(
        (await screen.findByRole("dialog"))
            .querySelector(".account-identity img")
            ?.getAttribute("src"),
    ).toBe(replacement);
    expect(debt.creditor.avatar).toBeNull();
    expect(
        fetcher.mock.calls.some(([input]) =>
            String(input).endsWith("/account/profile"),
        ),
    ).toBe(false);
});
