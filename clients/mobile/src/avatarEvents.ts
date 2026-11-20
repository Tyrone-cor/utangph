const listeners = new Set<
    (userId: string, avatar: string | null | undefined) => void
>();
export function notifyAvatar(
    userId: string,
    avatar: string | null | undefined,
) {
    listeners.forEach((listener) => listener(userId, avatar));
}
export function subscribeAvatar(
    listener: (userId: string, avatar: string | null | undefined) => void,
) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
