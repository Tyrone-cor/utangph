import { vi } from "vitest";
import { createElement } from "react";
import type { ReactNode } from "react";

const device = vi.hoisted(() => ({
    library: vi.fn(async () => ({ canceled: true })),
    camera: vi.fn(async () => ({ canceled: true })),
    permission: vi.fn(async () => ({ granted: true })),
    document: vi.fn(async () => ({ canceled: true })),
    manipulate: vi.fn(),
    share: vi.fn(async () => {}),
    available: vi.fn(async () => true),
    clipboard: vi.fn(async () => true),
    files: new Map<
        string,
        { contents: string; size: number; type: string; encoding?: string }
    >(),
}));
export { device };
vi.mock("expo-image-picker", () => ({
    launchImageLibraryAsync: device.library,
    launchCameraAsync: device.camera,
    requestCameraPermissionsAsync: device.permission,
}));
vi.mock("expo-image-manipulator", () => ({
    ImageManipulator: { manipulate: device.manipulate },
    SaveFormat: { JPEG: "jpeg" },
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: device.document }));
vi.mock("expo-clipboard", () => ({ setStringAsync: device.clipboard }));
vi.mock("expo-sharing", () => ({
    shareAsync: device.share,
    isAvailableAsync: device.available,
}));
vi.mock("../../mobile/node_modules/expo-file-system", () => ({
    Paths: { cache: "cache/" },
    File: class {
        uri: string;
        constructor(...paths: string[]) {
            this.uri = paths.join("");
        }
        get size() {
            return device.files.get(this.uri)?.size ?? 0;
        }
        get type() {
            return device.files.get(this.uri)?.type ?? "";
        }
        get exists() {
            return device.files.has(this.uri);
        }
        create() {
            device.files.set(this.uri, { contents: "", size: 0, type: "" });
        }
        write(contents: string, options: { encoding: string }) {
            device.files.set(this.uri, {
                contents,
                size: contents.length,
                type: "",
                encoding: options.encoding,
            });
        }
        async base64() {
            return device.files.get(this.uri)?.contents ?? "";
        }
        delete() {
            device.files.delete(this.uri);
        }
    },
}));
vi.mock("../../mobile/src/Icons", () => ({
    Icon: ({ name }: { name: string }) =>
        createElement("span", { "data-icon": name, "aria-hidden": true }),
    WalletLogo: () => createElement("span", { "data-icon": "wallet-logo" }),
}));
