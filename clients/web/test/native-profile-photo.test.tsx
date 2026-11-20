// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
    act,
    cleanup,
    fireEvent,
    render,
    waitFor,
} from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { AuthProvider } from "@untangph/auth/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { Avatar, AvatarProvider } from "../../mobile/src/Avatar";
import { notifyAvatar } from "../../mobile/src/avatarEvents";

const native = vi.hoisted(() => ({
    foreground: undefined as undefined | ((state: string) => void),
}));

// Render the native component's image and fallback through a DOM harness.
vi.mock("react-native", () => ({
    AppState: {
        addEventListener: (
            _event: string,
            callback: (state: string) => void,
        ) => {
            native.foreground = callback;
            return {
                remove: () => {
                    native.foreground = undefined;
                },
            };
        },
    },
    StyleSheet: { create: (styles: unknown) => styles },
    View: ({ children }: { children: ReactNode }) =>
        createElement("div", null, children),
    Text: ({ children }: { children: ReactNode }) =>
        createElement("span", null, children),
    Image: ({
        source,
        onError,
    }: {
        source: { uri: string };
        onError: () => void;
    }) => createElement("img", { src: source.uri, onError }),
}));

const photo = "data:image/png;base64,cHJpdmF0ZQ==";
const otherPhoto = "https://example.test/other.png";
const user = {
    id: "owner",
    name: "Profile Owner",
    email: "owner@example.test",
    public_avatar: null,
    email_verified_at: null,
    created_at: null,
    updated_at: null,
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it("uses the private owner photo throughout native avatars and refreshes it on return to the app", async () => {
    let avatar: string | undefined = photo;
    const fetcher = vi.fn<typeof fetch>(async (input) => {
        if (String(input).endsWith("/workspace"))
            return Response.json({ data: { state: { profile: { avatar } } } });
        return Response.json({
            data: user,
            meta: { token: "token", expires_at: null },
        });
    });
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        fetcher,
    );
    await session.restore();
    await session.login({
        email: user.email,
        password: "password",
        device_name: "test",
    });
    const { container } = render(
        <AuthProvider session={session}>
            <AvatarProvider>
                <Avatar name={user.name} accountId={user.id} large />
                <Avatar
                    name={user.name}
                    accountId={user.id}
                    src="/stale-public.png"
                />
                <Avatar name={user.name} accountId="other" src={otherPhoto} />
                <Avatar name="No Photo" accountId="no-photo" />
            </AvatarProvider>
        </AuthProvider>,
    );
    await waitFor(() =>
        expect(container.querySelector("img")?.getAttribute("src")).toBe(photo),
    );
    expect(
        Array.from(container.querySelectorAll("img"), (img) =>
            img.getAttribute("src"),
        ),
    ).toEqual([photo, photo, otherPhoto]);
    expect(container.textContent).toContain("NP");
    await act(async () =>
        notifyAvatar(user.id, "data:image/png;base64,aW1tZWRpYXRl"),
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
        "data:image/png;base64,aW1tZWRpYXRl",
    );
    await act(async () => notifyAvatar(user.id, null));
    expect(container.querySelectorAll("img")).toHaveLength(1);
    avatar = "data:image/png;base64,cmVwbGFjZW1lbnQ=";
    await act(async () => native.foreground?.("active"));
    await waitFor(() =>
        expect(container.querySelector("img")?.getAttribute("src")).toBe(
            avatar,
        ),
    );
    avatar = undefined;
    await act(async () => native.foreground?.("active"));
    await waitFor(() =>
        expect(container.querySelectorAll("img")).toHaveLength(1),
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
        otherPhoto,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
});
