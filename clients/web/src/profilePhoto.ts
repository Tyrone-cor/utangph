import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "@untangph/api-client";

// Only the signed-in owner's private workspace is read; other accounts use public photos.
export function useWorkspaceAvatar(api: ApiClient, userId?: string) {
    const [saved, setSaved] = useState<{
        userId: string;
        avatar?: string | null;
    }>();
    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        void api
            .request<{
                data: {
                    state: { profile?: { avatar?: string | null } } | null;
                };
            }>("/workspace", { signal: controller.signal })
            .then(({ body }) => {
                if (!controller.signal.aborted)
                    setSaved({
                        userId,
                        avatar: body?.data?.state?.profile?.avatar,
                    });
            })
            .catch(() => {
                // The public photo remains available if the workspace cannot be read.
            });
        return () => controller.abort();
    }, [api, userId]);
    return saved?.userId === userId ? saved?.avatar : undefined;
}

const maxPhotoBytes = 5 * 1024 * 1024;
const photoTypes = ["image/jpeg", "image/png", "image/webp"];

function readProfilePhoto(file: File): Promise<string> {
    if (
        !file.size ||
        file.size > maxPhotoBytes ||
        !photoTypes.includes(file.type)
    )
        return Promise.reject(
            new Error("Choose a JPG, PNG or WebP image up to 5 MB."),
        );
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        const fail = () =>
            reject(new Error("The photo could not be read. Choose it again."));
        reader.onload = () =>
            typeof reader.result === "string" ? resolve(reader.result) : fail();
        reader.onerror = fail;
        reader.onabort = fail;
        reader.readAsDataURL(file);
    });
}

export function useProfilePhoto(savedPhoto: string | null | undefined) {
    const [draft, setDraft] = useState<string | null | undefined>(),
        [reading, setReading] = useState(false),
        [error, setError] = useState("");
    const selection = useRef(0);
    useEffect(() => {
        ++selection.current;
        setDraft(undefined);
        setReading(false);
        setError("");
    }, [savedPhoto]);

    async function select(file?: File) {
        if (!file) return;
        const current = ++selection.current;
        setReading(true);
        setError("");
        try {
            const photo = await readProfilePhoto(file);
            if (current === selection.current) setDraft(photo);
        } catch (failure) {
            if (current === selection.current)
                setError((failure as Error).message);
        } finally {
            if (current === selection.current) setReading(false);
        }
    }

    function remove() {
        ++selection.current;
        setDraft(null);
        setReading(false);
        setError("");
    }

    return {
        avatar: draft === undefined ? (savedPhoto ?? null) : draft,
        reading,
        error,
        select,
        remove,
    };
}
