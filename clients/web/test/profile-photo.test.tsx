// @vitest-environment jsdom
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
import { Settings } from "../src/Pages";
import { PublicAccountSettings } from "../src/AccountLinking";
import { createDemoState } from "../src/finance";

const user = {
    id: "photo-owner",
    name: "Photo Owner",
    username: "photo_owner",
    email: "photo@example.test",
    email_verified_at: "2026-11-15T00:00:00Z",
    created_at: null,
    updated_at: null,
};

async function mount(kind: string) {
    const save = vi.fn();
    if (kind === "private") {
        const view = render(
            <BrowserRouter>
                <Settings
                    state={createDemoState()}
                    demo
                    onSave={save}
                    onSignIn={() => {}}
                    onLogout={async () => {}}
                    onReset={async () => {}}
                />
            </BrowserRouter>,
        );
        return {
            save,
            container: view.container,
            button: screen.getByRole<HTMLButtonElement>("button", {
                name: "Save profile",
            }),
        };
    }
    const transport = vi.fn<typeof fetch>(async (url, options) => {
        if (String(url).endsWith("/account/profile")) {
            save(JSON.parse(String(options?.body)));
            return Response.json({ data: {} });
        }
        return Response.json({
            data: user,
            meta: { token: "token", expires_at: null },
        });
    });
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        transport,
    );
    await session.restore();
    await session.login({
        email: user.email,
        password: "password",
        device_name: "test",
    });
    const view = render(
        <AuthProvider session={session}>
            <PublicAccountSettings />
        </AuthProvider>,
    );
    return {
        save,
        container: view.container,
        button: screen.getByRole<HTMLButtonElement>("button", {
            name: "Save account identity",
        }),
    };
}

beforeEach(() => window.history.replaceState({}, "", "/settings"));
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it("shows the signed-in user's own username as private in account settings", async () => {
    await mount("public");
    expect(
        screen.getByLabelText<HTMLInputElement>("Private username").value,
    ).toBe(user.username);
    expect(
        screen.getByText(/username is private and visible only to you/),
    ).toBeTruthy();
});

it.each(["private", "public"])(
    "previews and saves a 5 MB %s profile photo",
    async (kind) => {
        const dataUrl = "data:image/png;base64,cGhvdG8=";
        const read = vi
            .spyOn(FileReader.prototype, "readAsDataURL")
            .mockImplementation(function (this: FileReader) {
                Object.defineProperty(this, "result", { value: dataUrl });
                queueMicrotask(() =>
                    this.dispatchEvent(new ProgressEvent("load")),
                );
            });
        const { container, save, button } = await mount(kind);
        const input =
            container.querySelector<HTMLInputElement>('input[type="file"]')!;
        const previous = container.querySelector<HTMLImageElement>(
            ".profile-avatar-edit img",
        );
        if (previous) fireEvent.error(previous);
        fireEvent.change(input, {
            target: {
                files: [
                    new File([new Uint8Array(5 * 1024 * 1024)], "photo.png", {
                        type: "image/png",
                    }),
                ],
            },
        });
        expect(button.disabled).toBe(true);
        await waitFor(() => expect(button.disabled).toBe(false));
        expect(read.mock.calls[0][0]).toHaveProperty("size", 5 * 1024 * 1024);
        const preview = container.querySelector<HTMLImageElement>(
            kind === "private"
                ? ".profile-avatar-edit img"
                : ".public-avatar-preview",
        )!;
        expect(preview.src.startsWith("data:image/png;base64,")).toBe(true);
        expect(preview.style.visibility).not.toBe("hidden");
        expect(save).not.toHaveBeenCalled();
        fireEvent.click(button);
        await waitFor(() => expect(save).toHaveBeenCalledOnce());
        const saved = save.mock.calls[0][0];
        expect(kind === "private" ? saved.profile.avatar : saved.avatar).toBe(
            preview.src,
        );
    },
);

it.each(["private", "public"])(
    "rejects oversized and unsupported %s photos and recovers with a valid selection",
    async (kind) => {
        const { container, save, button } = await mount(kind);
        const input =
            container.querySelector<HTMLInputElement>('input[type="file"]')!;
        for (const file of [
            new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png", {
                type: "image/png",
            }),
            new File(["<svg/>"], "photo.svg", { type: "image/svg+xml" }),
        ]) {
            fireEvent.change(input, { target: { files: [file] } });
            expect(await screen.findByRole("alert")).toHaveProperty(
                "textContent",
                "Choose a JPG, PNG or WebP image up to 5 MB.",
            );
            expect(button.disabled).toBe(true);
            fireEvent.click(button);
            expect(save).not.toHaveBeenCalled();
        }
        fireEvent.change(input, {
            target: {
                files: [
                    new File(["photo"], "photo.webp", { type: "image/webp" }),
                ],
            },
        });
        await waitFor(() => expect(button.disabled).toBe(false));
        expect(screen.queryByRole("alert")).toBeNull();
    },
);

it.each(["private", "public"])(
    "reports %s photo read failures",
    async (kind) => {
        const { container, button } = await mount(kind);
        vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(
            function (this: FileReader) {
                this.dispatchEvent(new ProgressEvent("error"));
            },
        );
        fireEvent.change(container.querySelector('input[type="file"]')!, {
            target: {
                files: [
                    new File(["photo"], "photo.jpg", { type: "image/jpeg" }),
                ],
            },
        });
        expect(await screen.findByRole("alert")).toHaveProperty(
            "textContent",
            "The photo could not be read. Choose it again.",
        );
        expect(button.disabled).toBe(true);
    },
);

it("keeps the most recently selected photo when reads finish out of order", async () => {
    const { container } = await mount("public");
    const readers: FileReader[] = [];
    vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(
        function (this: FileReader) {
            readers.push(this);
        },
    );
    const input = container.querySelector('input[type="file"]')!;
    for (const name of ["first.png", "second.png"])
        fireEvent.change(input, {
            target: {
                files: [new File(["photo"], name, { type: "image/png" })],
            },
        });
    for (const index of [1, 0]) {
        Object.defineProperty(readers[index], "result", {
            value: `data:image/png;base64,photo${index}`,
        });
        await act(async () =>
            readers[index].dispatchEvent(new ProgressEvent("load")),
        );
    }
    expect(
        screen.getByAltText("Public avatar preview").getAttribute("src"),
    ).toBe("data:image/png;base64,photo1");
});
