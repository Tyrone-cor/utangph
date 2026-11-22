// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "@untangph/auth/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { App } from "../src/App";
import { Avatar, AvatarProvider } from "../src/Avatar";
import { AccountAccess } from "../src/AccountAccess";
import { createDemoState, createEmptyState } from "../src/finance";
import { decodeWorkspace, encodeWorkspace } from "../src/workspace";

const photo = "data:image/png;base64,cGhvdG8=";
const user = {
    id: "profile-owner",
    name: "Account Owner",
    email: "owner@example.test",
    has_pin: true,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};

beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/demo/settings");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function demo() {
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        vi.fn(),
    );
    return render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
}

it("shows the saved profile in navigation, group members and contributions after edits and reloads", async () => {
    localStorage.setItem("utangph.demo.v1", JSON.stringify(createDemoState()));
    let view = demo();
    await screen.findByLabelText("Display name");
    fireEvent.change(screen.getByLabelText("Display name"), {
        target: { value: "Updated Owner" },
    });
    fireEvent.change(view.container.querySelector('input[name="avatar"]')!, {
        target: {
            files: [new File(["photo"], "photo.png", { type: "image/png" })],
        },
    });
    await waitFor(() =>
        expect(
            view.container
                .querySelector(".profile-avatar-edit img")
                ?.getAttribute("src"),
        ).toBe(photo),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByText("Profile saved");
    expect(
        view.container
            .querySelector(".profile-button img")
            ?.getAttribute("src"),
    ).toBe(photo);
    expect(view.container.querySelector(".profile-button b")?.textContent).toBe(
        "Updated Owner",
    );
    expect(
        view.container
            .querySelector(".mobile-bottom-nav button img")
            ?.getAttribute("src"),
    ).toBe(photo);

    fireEvent.click(screen.getByRole("link", { name: "Barkada Trip" }));
    fireEvent.click(await screen.findByRole("button", { name: "Members" }));
    expect(
        view.container.querySelector(".member-row img")?.getAttribute("src"),
    ).toBe(photo);
    fireEvent.click(screen.getByRole("button", { name: "Contributions" }));
    expect(
        view.container
            .querySelector(".contribution-row img")
            ?.getAttribute("src"),
    ).toBe(photo);
    view.unmount();
    view = demo();
    await screen.findByRole("button", { name: "Contributions" });
    expect(
        view.container
            .querySelector(".profile-button img")
            ?.getAttribute("src"),
    ).toBe(photo);
    expect(
        view.container
            .querySelector(".contribution-row img")
            ?.getAttribute("src"),
    ).toBe(photo);
});

it("uses initials for a real name instead of borrowing a demo portrait", () => {
    const { container, rerender } = render(<Avatar name="Joaquin" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("J");
    rerender(
        <Avatar
            name="You"
            profile={{ name: "Updated Owner", displayName: "Updated Owner" }}
        />,
    );
    expect(container.textContent).toBe("UO");
});

it("recovers from a failed image and displays a replacement photo", () => {
    const { container, rerender } = render(
        <Avatar name="Updated Owner" src="/missing-photo.jpg" />,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("UO");
    rerender(<Avatar name="Updated Owner" src={photo} />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(photo);
});

it("resolves the owner's photo by account ID and You without borrowing it for another account", () => {
    const profile = { name: "Same Name", displayName: "Owner", avatar: photo };
    const contents = (
        <>
            <Avatar
                name="Public Owner"
                accountId={user.id}
                src="/old-photo.png"
            />
            <Avatar name="You" />
            <Avatar name="Same Name" accountId="another-account" />
        </>
    );
    const { container, rerender } = render(
        <AvatarProvider userId={user.id} profile={profile}>
            {contents}
        </AvatarProvider>,
    );
    const avatars = container.querySelectorAll(".avatar");
    expect(avatars[0].querySelector("img")?.getAttribute("src")).toBe(photo);
    expect(avatars[1].querySelector("img")?.getAttribute("src")).toBe(photo);
    expect(avatars[2].querySelector("img")).toBeNull();
    expect(avatars[2].textContent).toBe("SN");
    rerender(
        <AvatarProvider
            userId={user.id}
            profile={{ ...profile, avatar: undefined }}
        >
            {contents}
        </AvatarProvider>,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(avatars[0].textContent).toBe("O");
});

it("loads the saved private photo for the account overview", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
        if (String(input).endsWith("/workspace"))
            return Response.json({
                data: { state: { profile: { avatar: photo } } },
            });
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
    const { container } = render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <AccountAccess />
            </BrowserRouter>
        </AuthProvider>,
    );
    await waitFor(() =>
        expect(
            container
                .querySelector(".access-account-card img")
                ?.getAttribute("src"),
        ).toBe(photo),
    );
});

it("refreshes the account overview from the updated public identity", async () => {
    let identity = {
        ...user,
        public_display_name: "Public Owner",
        public_avatar: photo,
    };
    const fetcher = vi.fn<typeof fetch>(async () =>
        Response.json({
            data: identity,
            meta: { token: "token", expires_at: null },
        }),
    );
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
    const { container } = render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <AccountAccess />
            </BrowserRouter>
        </AuthProvider>,
    );
    expect(screen.getByRole("heading", { name: "Public Owner" })).toBeTruthy();
    expect(
        container
            .querySelector(".access-account-card img")
            ?.getAttribute("src"),
    ).toBe(photo);
    identity = {
        ...identity,
        public_display_name: "New Identity",
        public_avatar: "data:image/png;base64,bmV3",
    };
    await act(async () => session.refresh());
    expect(screen.getByRole("heading", { name: "New Identity" })).toBeTruthy();
    expect(
        container
            .querySelector(".access-account-card img")
            ?.getAttribute("src"),
    ).toBe(identity.public_avatar);
});

it("keeps both profile forms, navigation and workspace revisions synchronized across photo edits", async () => {
    let identity = {
        ...user,
        username: "profile_owner",
        public_display_name: "Account Owner",
        public_avatar: null as string | null,
    };
    let state = createEmptyState({
        name: user.name,
        displayName: "Owner",
        email: user.email,
    });
    state.groups = [
        {
            id: "friends",
            name: "Friends",
            category: "Travel",
            description: "",
            members: ["You", "Friend"],
            goals: [],
        },
    ];
    let revision = 1;
    const fetcher = vi.fn<typeof fetch>(async (input, options) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/account/profile")) {
            identity = {
                ...identity,
                ...JSON.parse(String(options?.body)),
                public_avatar: JSON.parse(String(options?.body)).avatar,
            };
            if (state.profile.avatar !== identity.public_avatar) {
                state.profile.avatar = identity.public_avatar;
                revision++;
            }
            return Response.json({ data: identity });
        }
        if (path.endsWith("/workspace")) {
            if (options?.method === "PUT") {
                const body = JSON.parse(String(options.body));
                if (body.revision !== revision)
                    return Response.json({}, { status: 409 });
                state = decodeWorkspace(body.state);
                identity.public_avatar = state.profile.avatar ?? null;
                revision++;
            }
            return Response.json({
                data: {
                    revision,
                    state: encodeWorkspace(state),
                    sharing_available: true,
                },
            });
        }
        if (
            path.endsWith("/debts") ||
            path.endsWith("/notifications") ||
            path.endsWith("/reminders")
        )
            return Response.json([]);
        return Response.json({
            data: identity,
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
    window.history.replaceState({}, "", "/settings");
    const { container } = render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
    const input = await screen.findByLabelText(/Public avatar \(optional\)/);
    fireEvent.change(input, {
        target: {
            files: [new File(["photo"], "photo.png", { type: "image/png" })],
        },
    });
    await screen.findByAltText("Public avatar preview");
    fireEvent.click(
        screen.getByRole("button", { name: "Save account identity" }),
    );
    await screen.findByText("Public account identity saved.");
    expect(
        container.querySelector(".profile-button img")?.getAttribute("src"),
    ).toBe(photo);
    expect(
        container
            .querySelector(".mobile-bottom-nav button img")
            ?.getAttribute("src"),
    ).toBe(photo);
    expect(state.profile.avatar).toBe(photo);
    expect(
        container
            .querySelector(".profile-avatar-edit img")
            ?.getAttribute("src"),
    ).toBe(photo);
    const replacement = "data:image/png;base64,cmVwbGFjZW1lbnQ=";
    fireEvent.change(container.querySelector('input[name="avatar"]')!, {
        target: {
            files: [
                new File(["replacement"], "replacement.png", {
                    type: "image/png",
                }),
            ],
        },
    });
    await waitFor(() =>
        expect(
            container
                .querySelector(".profile-avatar-edit img")
                ?.getAttribute("src"),
        ).toBe(replacement),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByText("Profile saved");
    await waitFor(() =>
        expect(
            screen.getByAltText("Public avatar preview").getAttribute("src"),
        ).toBe(replacement),
    );
    fireEvent.click(
        screen.getByRole("button", { name: "Save account identity" }),
    );
    await waitFor(() =>
        expect(
            fetcher.mock.calls.filter(([url]) =>
                String(url).endsWith("/account/profile"),
            ),
        ).toHaveLength(2),
    );
    const publicSaves = fetcher.mock.calls.filter(([url]) =>
        String(url).endsWith("/account/profile"),
    );
    expect(JSON.parse(String(publicSaves[1][1]?.body)).avatar).toBe(
        replacement,
    );
    expect(revision).toBe(3);
    fireEvent.click(screen.getByRole("link", { name: "Friends" }));
    fireEvent.click(await screen.findByRole("button", { name: "Members" }));
    expect(
        container.querySelector(".member-row img")?.getAttribute("src"),
    ).toBe(replacement);
});
