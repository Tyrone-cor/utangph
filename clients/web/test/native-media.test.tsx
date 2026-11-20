// @vitest-environment jsdom
import { device } from "./native-platform";
import { afterEach, expect, it, vi } from "vitest";
import {
    chooseAttachment,
    choosePhoto,
    exportFile,
} from "../../mobile/src/media";
vi.mock("react-native", () => ({ Image: () => null, View: () => null }));
vi.mock("../../mobile/src/ui", () => ({
    Button: () => null,
    Notice: () => null,
    s: {},
}));
afterEach(() => {
    vi.clearAllMocks();
    device.files.clear();
});

it("keeps the existing photo when selection is cancelled and handles camera denial", async () => {
    device.library.mockResolvedValueOnce({ canceled: true });
    await expect(choosePhoto()).resolves.toBeUndefined();
    expect(device.manipulate).not.toHaveBeenCalled();
    device.permission.mockResolvedValueOnce({ granted: false });
    await expect(choosePhoto(true)).rejects.toThrow("Allow camera access");
    expect(device.camera).not.toHaveBeenCalled();
});
it("re-encodes a photo within the API limit and releases image resources", async () => {
    device.library.mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "local", width: 2000, height: 1000, fileSize: 10000 }],
    } as never);
    const resize = vi.fn(),
        releaseContext = vi.fn(),
        releaseImage = vi.fn(),
        save = vi.fn(async () => ({ base64: "cGhvdG8=" }));
    device.manipulate.mockReturnValue({
        resize,
        release: releaseContext,
        renderAsync: async () => ({ release: releaseImage, saveAsync: save }),
    });
    await expect(choosePhoto()).resolves.toBe(
        "data:image/jpeg;base64,cGhvdG8=",
    );
    expect(resize).toHaveBeenCalledWith({ width: 640 });
    expect(save).toHaveBeenCalledWith({
        format: "jpeg",
        compress: 0.8,
        base64: true,
    });
    expect(releaseContext).toHaveBeenCalledOnce();
    expect(releaseImage).toHaveBeenCalledOnce();
});
it("rejects oversized photo input and output", async () => {
    device.library.mockResolvedValueOnce({
        canceled: false,
        assets: [
            {
                uri: "local",
                width: 1000,
                height: 1000,
                fileSize: 6 * 1024 * 1024,
            },
        ],
    } as never);
    await expect(choosePhoto()).rejects.toThrow("up to 5 MB");
    expect(device.manipulate).not.toHaveBeenCalled();
    device.library.mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "local", width: 1000, height: 1000, fileSize: 1000 }],
    } as never);
    const release = vi.fn();
    device.manipulate.mockReturnValue({
        resize: vi.fn(),
        release,
        renderAsync: async () => ({
            release,
            saveAsync: async () => ({ base64: "a".repeat(800000) }),
        }),
    });
    await expect(choosePhoto()).rejects.toThrow("too large");
    expect(release).toHaveBeenCalledTimes(2);
});
it("reads PDF receipts and rejects oversized or unsupported attachments", async () => {
    device.document.mockResolvedValueOnce({ canceled: true });
    await expect(chooseAttachment()).resolves.toBeUndefined();
    device.files.set("receipt", {
        contents: "JVBERi0=",
        size: 100,
        type: "application/pdf",
    });
    device.document.mockResolvedValueOnce({
        canceled: false,
        assets: [
            {
                uri: "receipt",
                name: "receipt.pdf",
                mimeType: "application/pdf",
            },
        ],
    } as never);
    await expect(chooseAttachment()).resolves.toEqual({
        name: "receipt.pdf",
        data: "data:application/pdf;base64,JVBERi0=",
    });
    device.files.set("receipt", {
        contents: "a",
        size: 700 * 1024,
        type: "image/png",
    });
    device.document.mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "receipt", name: "large.png", mimeType: "image/png" }],
    } as never);
    await expect(chooseAttachment()).rejects.toThrow("up to 600 KB");
    device.document.mockResolvedValueOnce({
        canceled: false,
        assets: [
            { uri: "receipt", name: "unsafe.html", mimeType: "text/html" },
        ],
    } as never);
    await expect(chooseAttachment()).rejects.toThrow("JPG, PNG, WebP or PDF");
});
it("exports real UTF-8 and binary files and cleans up after sharing fails", async () => {
    device.share.mockImplementationOnce(async () => {
        expect([...device.files.values()][0]).toMatchObject({
            contents: "₱150.00",
            encoding: "utf8",
        });
    });
    await exportFile("report.csv", "₱150.00", "text/csv");
    expect(device.share).toHaveBeenCalledWith(
        "cache/report.csv",
        expect.objectContaining({ mimeType: "text/csv" }),
    );
    expect(device.files.size).toBe(0);
    device.share.mockImplementationOnce(async () => {
        expect([...device.files.values()][0]).toMatchObject({
            contents: "JVBERi0=",
            encoding: "base64",
        });
        throw new Error("Cancelled");
    });
    await expect(
        exportFile("receipt.pdf", "JVBERi0=", "application/pdf", true),
    ).rejects.toThrow("Cancelled");
    expect(device.files.size).toBe(0);
});
