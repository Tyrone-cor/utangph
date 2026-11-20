import {
    ApiError,
    ApiTimeoutError,
    createApiClient,
} from "@untangph/api-client";
import type {
    ApiClient,
    AuthSession,
    LoginInput,
    RegisterInput,
    User,
} from "@untangph/api-client";

export interface StoredSession {
    token: string;
    expiresAt: string | null;
}

export interface SessionStorage {
    read(): Promise<StoredSession | null>;
    write(session: StoredSession): Promise<void>;
    clear(): Promise<void>;
}

export interface SessionState {
    status: "loading" | "anonymous" | "authenticated";
    user: User | null;
    expiresAt: string | null;
    message: string | null;
}

export function createMemoryStorage(): SessionStorage {
    let value: StoredSession | null = null;
    return {
        read: async () => value,
        write: async (session) => {
            value = session;
        },
        clear: async () => {
            value = null;
        },
    };
}

export function parseStoredSession(value: string | null): StoredSession | null {
    if (!value) return null;
    try {
        const data: unknown = JSON.parse(value);
        if (
            typeof data !== "object" ||
            data === null ||
            !("token" in data) ||
            !("expiresAt" in data)
        )
            return null;
        if (typeof data.token !== "string" || !data.token.trim()) return null;
        if (
            data.expiresAt !== null &&
            (typeof data.expiresAt !== "string" ||
                !Number.isFinite(Date.parse(data.expiresAt)))
        )
            return null;
        return { token: data.token, expiresAt: data.expiresAt };
    } catch {
        return null;
    }
}

export function describeError(error: unknown): string {
    if (error instanceof ApiTimeoutError) return error.message;
    if (error instanceof ApiError) {
        const fieldMessage = Object.values(
            error.problem?.errors ?? {},
        ).flat()[0];
        if (fieldMessage) return fieldMessage;
        if (error.status === 429)
            return "Too many attempts. Please wait a moment before trying again.";
        return (
            error.problem?.detail ??
            `The request could not be completed (${error.status}).`
        );
    }
    return "We could not connect. Check your connection and try again.";
}

export class Session {
    readonly api: ApiClient;
    private token: string | null = null;
    private listeners = new Set<() => void>();
    private restoration: Promise<void> | undefined;
    private revision = 0;
    private state: SessionState = {
        status: "loading",
        user: null,
        expiresAt: null,
        message: null,
    };

    constructor(
        private readonly storage: SessionStorage,
        baseUrl: string,
        fetchImpl?: typeof fetch,
    ) {
        this.api = createApiClient({
            baseUrl,
            getToken: () => this.token,
            fetch: fetchImpl,
        });
    }

    getSnapshot = (): SessionState => this.state;
    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    private publish(state: SessionState): void {
        this.state = state;
        this.listeners.forEach((listener) => listener());
    }

    restore(): Promise<void> {
        this.restoration ??= this.restoreStoredSession();
        return this.restoration;
    }

    private async restoreStoredSession(): Promise<void> {
        const revision = this.revision;
        try {
            const saved = await this.storage.read();
            if (revision !== this.revision) return;
            if (!saved) {
                this.publish({
                    status: "anonymous",
                    user: null,
                    expiresAt: null,
                    message: null,
                });
                return;
            }
            if (saved.expiresAt && Date.parse(saved.expiresAt) <= Date.now()) {
                await this.clear(
                    "Your session has expired. Please sign in again.",
                );
                return;
            }
            this.token = saved.token;
            const { data: user } = await this.api.auth.me();
            if (revision !== this.revision) return;
            this.publish({
                status: "authenticated",
                user,
                expiresAt: saved.expiresAt,
                message: null,
            });
        } catch (error) {
            if (revision !== this.revision) return;
            if (error instanceof ApiError && error.status === 401) {
                await this.clear(
                    "Your session has expired. Please sign in again.",
                );
            } else {
                this.token = null;
                this.restoration = undefined;
                this.publish({
                    status: "anonymous",
                    user: null,
                    expiresAt: null,
                    message: describeError(error),
                });
            }
        }
    }

    private async accept(session: AuthSession): Promise<void> {
        const saved = {
            token: session.meta.token,
            expiresAt: session.meta.expires_at,
        };
        try {
            await this.storage.write(saved);
        } catch {
            // Do not leave a live server token behind when secure persistence fails.
            this.token = saved.token;
            try {
                await this.api.auth.logout();
            } catch {
                /* The token will expire server-side. */
            }
            this.token = null;
            throw new Error("Session storage is unavailable.");
        }
        this.revision++;
        this.token = saved.token;
        this.publish({
            status: "authenticated",
            user: session.data,
            expiresAt: saved.expiresAt,
            message: null,
        });
    }

    async login(input: LoginInput): Promise<void> {
        await this.accept(await this.api.auth.login(input));
    }

    async register(
        input: RegisterInput,
        idempotencyKey: string,
    ): Promise<void> {
        await this.accept(
            await this.api.auth.register(input, { idempotencyKey }),
        );
    }

    async refresh(): Promise<void> {
        const revision = this.revision;
        try {
            const { data: user } = await this.api.auth.me();
            if (revision === this.revision)
                this.publish({ ...this.state, user });
        } catch (error) {
            if (
                revision === this.revision &&
                error instanceof ApiError &&
                error.status === 401
            ) {
                await this.clear(
                    "Your session has expired. Please sign in again.",
                );
            }
            throw error;
        }
    }

    async sendVerification(): Promise<void> {
        try {
            await this.api.request("/auth/email/verification-notification", {
                method: "POST",
            });
        } catch (error) {
            if (error instanceof ApiError && error.status === 401)
                await this.clear("Please sign in again.");
            throw error;
        }
    }

    async logout(): Promise<void> {
        let message: string | null = null;
        try {
            await this.api.auth.logout();
        } catch (error) {
            if (!(error instanceof ApiError && error.status === 401)) {
                message =
                    "Signed out on this device. We could not revoke the server session; it will expire automatically.";
            }
        }
        await this.clear(message);
    }

    async clear(message: string | null = null): Promise<void> {
        this.revision++;
        this.token = null;
        this.publish({
            status: "anonymous",
            user: null,
            expiresAt: null,
            message,
        });
        try {
            await this.storage.clear();
        } catch {
            this.publish({
                ...this.state,
                message:
                    "Signed out, but saved credentials could not be removed. Clear this app’s storage before sharing this device.",
            });
        }
    }
}
