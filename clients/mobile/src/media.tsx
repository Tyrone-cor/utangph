import { useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as Clipboard from "expo-clipboard";
import type { Attachment } from "../../shared/finance";
import { Button, Notice, s } from "./ui";
import { errorMessage } from "./errors";
import { Icon } from "./Icons";
import { colors, radius, space } from "./theme";

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxAttachment = 600 * 1024;

export async function choosePhoto(camera = false): Promise<string | undefined> {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        throw new Error(
            "Allow camera access in your phone settings to take a photo.",
        );
    const result = await (
        camera
            ? ImagePicker.launchCameraAsync
            : ImagePicker.launchImageLibraryAsync
    )({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024)
        throw new Error("Choose a photo up to 5 MB.");
    // Re-encode to remove metadata and keep the saved photo within the API's limit.
    const context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: 1024,
        maxHeight: 1024,
    });
    let image: Awaited<ReturnType<typeof context.renderAsync>> | undefined;
    try {
        context.resize(
            asset.width >= asset.height
                ? { width: Math.min(asset.width, 640) }
                : { height: Math.min(asset.height, 640) },
        );
        image = await context.renderAsync();
        const output = await image.saveAsync({
            format: SaveFormat.JPEG,
            compress: 0.8,
            base64: true,
        });
        if (!output.base64 || output.base64.length > 799000)
            throw new Error("This photo is too large. Choose a smaller image.");
        return `data:image/jpeg;base64,${output.base64}`;
    } finally {
        image?.release();
        context.release();
    }
}

export async function chooseAttachment(): Promise<Attachment | undefined> {
    const result = await DocumentPicker.getDocumentAsync({
        type: [...imageTypes, "application/pdf"],
        copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0],
        file = new File(asset.uri);
    const type = asset.mimeType ?? file.type;
    if (
        ![...imageTypes, "application/pdf"].includes(type) ||
        !file.size ||
        file.size > maxAttachment
    )
        throw new Error("Choose a JPG, PNG, WebP or PDF up to 600 KB.");
    const data = `data:${type};base64,${await file.base64()}`;
    if (data.length > 850000) throw new Error("This attachment is too large.");
    return { name: asset.name.slice(0, 160), data };
}

export async function copyText(text: string) {
    await Clipboard.setStringAsync(text);
}

export async function exportFile(
    name: string,
    contents: string,
    mimeType: string,
    base64 = false,
) {
    if (!(await Sharing.isAvailableAsync()))
        throw new Error("File sharing is unavailable on this device.");
    const file = new File(Paths.cache, name.replace(/[^a-zA-Z0-9._-]/g, "_"));
    try {
        file.create({ overwrite: true });
        file.write(contents, { encoding: base64 ? "base64" : "utf8" });
        await Sharing.shareAsync(file.uri, {
            mimeType,
            dialogTitle: name,
            UTI:
                mimeType === "application/pdf"
                    ? "com.adobe.pdf"
                    : mimeType === "text/csv"
                      ? "public.comma-separated-values-text"
                      : undefined,
        });
    } finally {
        if (file.exists) file.delete();
    }
}

export function AttachmentView({ attachment }: { attachment: Attachment }) {
    const [error, setError] = useState("");
    return (
        <View style={s.stack}>
            {attachment.data.startsWith("data:image/") && (
                <Image
                    source={{ uri: attachment.data }}
                    accessibilityLabel={attachment.name}
                    resizeMode="contain"
                    style={{
                        width: "100%",
                        height: 230,
                        borderRadius: radius.md,
                        backgroundColor: colors.paper,
                    }}
                />
            )}
            <Button
                title={`Open / save ${attachment.name}`}
                icon="download"
                secondary
                compact
                onPress={() => {
                    const match = /^data:([^;]+);base64,(.+)$/.exec(
                        attachment.data,
                    );
                    if (!match) {
                        setError("This attachment could not be opened.");
                        return;
                    }
                    void exportFile(
                        attachment.name,
                        match[2],
                        match[1],
                        true,
                    ).catch((e) => setError(errorMessage(e)));
                }}
            />
            <Notice error>{error}</Notice>
        </View>
    );
}

export function AttachmentInput({
    value,
    onChange,
    onBusyChange,
}: {
    value?: Attachment;
    onChange: (value?: Attachment) => void;
    onBusyChange?: (busy: boolean) => void;
}) {
    const [busy, setBusy] = useState(false),
        [error, setError] = useState("");
    return (
        <View style={s.stack}>
            {value && <AttachmentView attachment={value} />}
            <Button
                title={
                    value
                        ? "Replace receipt or attachment"
                        : "Add receipt or attachment"
                }
                icon="paperclip"
                secondary
                busy={busy}
                onPress={() => {
                    setBusy(true);
                    onBusyChange?.(true);
                    setError("");
                    void chooseAttachment()
                        .then((a) => {
                            if (a) onChange(a);
                        })
                        .catch((e) => setError(errorMessage(e)))
                        .finally(() => {
                            setBusy(false);
                            onBusyChange?.(false);
                        });
                }}
            />
            {value && (
                <Button
                    title="Remove attachment"
                    icon="trash"
                    secondary
                    disabled={busy}
                    onPress={() => onChange(undefined)}
                />
            )}
            <Notice error>{error}</Notice>
        </View>
    );
}

export function PhotoEditor({
    value,
    onChange,
    onBusyChange,
}: {
    value?: string | null;
    onChange: (value: string | null) => void;
    onBusyChange?: (busy: boolean) => void;
}) {
    const [busy, setBusy] = useState(false),
        [error, setError] = useState("");
    const active = useRef(false);
    async function select(camera: boolean) {
        if (active.current) return;
        active.current = true;
        setBusy(true);
        onBusyChange?.(true);
        setError("");
        try {
            const photo = await choosePhoto(camera);
            if (photo) onChange(photo);
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            active.current = false;
            setBusy(false);
            onBusyChange?.(false);
        }
    }
    return (
        <View style={s.stack}>
            <Text style={s.label}>Photo</Text>
            {value && (
                <Image
                    source={{ uri: value }}
                    accessibilityLabel="Profile photo preview"
                    style={{
                        width: 100,
                        height: 100,
                        borderRadius: 50,
                        alignSelf: "center",
                    }}
                />
            )}
            {!value && (
                <View
                    style={{
                        width: 80,
                        height: 80,
                        borderRadius: 40,
                        backgroundColor: colors.sage,
                        alignSelf: "center",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Icon name="image" size={28} />
                </View>
            )}
            <View
                style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: space.sm,
                }}
            >
                <View style={{ flex: 1, minWidth: 110 }}>
                    <Button
                        title="Change photo"
                        icon="upload"
                        secondary
                        compact
                        busy={busy}
                        onPress={() => void select(false)}
                    />
                </View>
                <View style={{ flex: 1, minWidth: 110 }}>
                    <Button
                        title="Take a photo"
                        icon="image"
                        secondary
                        compact
                        disabled={busy}
                        onPress={() => void select(true)}
                    />
                </View>
            </View>
            {value && (
                <Button
                    title="Remove photo"
                    icon="trash"
                    secondary
                    disabled={busy}
                    onPress={() => onChange(null)}
                />
            )}
            <Notice error>{error}</Notice>
        </View>
    );
}
