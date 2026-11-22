// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApiClient } from "@untangph/api-client";
import type { ApiClient } from "@untangph/api-client";
import { addDebt, createEmptyState } from "../../shared/finance";
import type { AppState } from "../../shared/finance";
import { encodeWorkspace } from "../../shared/workspace";
import type { SharedDebt } from "../../shared/sharing";
import { useWorkspace } from "../../mobile/src/useWorkspace";

const native = vi.hoisted(() => ({
    foreground: undefined as undefined | ((next: string) => void),
    auth: null as unknown as {
        session: { api: ApiClient; clear: ReturnType<typeof vi.fn> };
        user: { id: string; name: string; email: string };
    },
}));
vi.mock("react-native", () => ({
    AppState: {
        currentState: "active",
        addEventListener: (
            _event: string,
            listener: (next: string) => void,
        ) => {
            native.foreground = listener;
            return {
                remove: () => {
                    native.foreground = undefined;
                },
            };
        },
    },
}));
vi.mock("@untangph/auth/react", () => ({ useAuth: () => native.auth }));
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));

const empty = () =>
    createEmptyState({
        name: "Ana Cruz",
        displayName: "Ana",
        email: "ana@example.test",
    });
const response = (
    state: AppState | null = empty(),
    revision = 1,
    sharing = false,
) =>
    Response.json({
        data: {
            state: state === null ? null : encodeWorkspace(state),
            revision,
            sharing_available: sharing,
        },
    });
function setup(fetcher: typeof fetch) {
    native.auth = {
        session: {
            api: createApiClient({
                baseUrl: "https://api.example.test/v1",
                getToken: () => "token",
                fetch: fetcher,
            }),
            clear: vi.fn(async () => {}),
        },
        user: { id: "owner", name: "Ana Cruz", email: "ana@example.test" },
    };
    return renderHook(() => useWorkspace());
}
function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}
beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it("loads web records and persists the wire format with the exact loaded revision", async () => {
    const state = addDebt(empty(), {
        person: "Bea",
        description: "Dinner",
        amount: 12345,
        direction: "lent",
    });
    const fetcher = vi.fn<typeof fetch>(async (_input, init) =>
        init?.method === "PUT" ? response(state, 8) : response(state, 7),
    );
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.state.debts[0].amount).toBe(12345);
    await act(async () => {
        expect(await result.current.save(state)).toBe(true);
    });
    const write = fetcher.mock.calls.find(
        ([, init]) => init?.method === "PUT",
    )![1]!;
    expect(JSON.parse(String(write.body))).toEqual({
        revision: 7,
        state: encodeWorkspace(state),
    });
    expect(result.current.message).toBe("Changes saved");
});

it("refuses writes when the initial response is incomplete or shared records cannot load", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) =>
        String(input).includes("/workspace")
            ? response(empty(), 2, true)
            : Response.json({ detail: "Unavailable" }, { status: 503 }),
    );
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.ready).toBe(false);
    await act(async () => {
        expect(await result.current.save(empty())).toBe(false);
    });
    expect(fetcher.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(
        false,
    );
});

it("keeps a refresh that began before a save from replacing the saved state", async () => {
    const stale = deferred<Response>();
    let reads = 0;
    const next = {
        ...empty(),
        profile: { ...empty().profile, displayName: "Updated Ana" },
    };
    const fetcher = vi.fn<typeof fetch>(async (_input, init) =>
        init?.method === "PUT"
            ? response(next, 2)
            : ++reads === 1
              ? response(empty(), 1)
              : stale.promise,
    );
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    let refresh!: Promise<void>;
    act(() => {
        refresh = result.current.refresh();
    });
    await act(async () => {
        await result.current.save(next);
    });
    await act(async () => {
        stale.resolve(response(empty(), 1));
        await refresh;
    });
    expect(result.current.state.profile.displayName).toBe("Updated Ana");
});

it("allows only one outstanding workspace write even before React rerenders", async () => {
    const pending = deferred<Response>();
    const fetcher = vi.fn<typeof fetch>(async (_input, init) =>
        init?.method === "PUT" ? pending.promise : response(),
    );
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    let first!: Promise<boolean>;
    await act(async () => {
        first = result.current.save(empty());
        expect(await result.current.save(empty())).toBe(false);
    });
    expect(
        fetcher.mock.calls.filter(([, init]) => init?.method === "PUT"),
    ).toHaveLength(1);
    await act(async () => {
        pending.resolve(response(empty(), 2));
        await first;
    });
});

it("keeps a conflict blocked through foreground polling until the user reloads", async () => {
    let writes = 0;
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
        if (init?.method === "PUT" && ++writes === 1)
            return Response.json(
                { type: "conflict", title: "Conflict", status: 409 },
                { status: 409 },
            );
        return response(empty(), writes + 1);
    });
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
        expect(await result.current.save(empty())).toBe(false);
    });
    expect(result.current.conflict).toBe(true);
    const count = fetcher.mock.calls.length;
    act(() => native.foreground?.("active"));
    expect(fetcher.mock.calls).toHaveLength(count);
    await act(async () => {
        expect(await result.current.save(empty())).toBe(false);
    });
    await act(async () => {
        await result.current.refresh();
    });
    expect(result.current.conflict).toBe(false);
    await act(async () => {
        expect(await result.current.save(empty())).toBe(true);
    });
    expect(writes).toBe(2);
});

it("reuses a payment idempotency key after a lost response and leaves failures visible", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
        if (String(input).includes("/payments"))
            throw new TypeError("Network unavailable");
        return response();
    });
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
        await result.current.mutate(
            "/debts/test/payments",
            { amount: 100, method: "Cash" },
            "Saved",
            true,
        );
    });
    expect(result.current.error).not.toBe("");
    await act(async () => {
        await result.current.mutate(
            "/debts/test/payments",
            { amount: 100, method: "Cash" },
            "Saved",
            true,
        );
    });
    const calls = fetcher.mock.calls.filter(([input]) =>
        String(input).includes("/payments"),
    );
    expect(calls).toHaveLength(2);
    expect(new Headers(calls[0][1]?.headers).get("Idempotency-Key")).toBe(
        new Headers(calls[1][1]?.headers).get("Idempotency-Key"),
    );
    expect(JSON.parse(String(calls[0][1]?.body)).client_id).toBe(
        JSON.parse(String(calls[1][1]?.body)).client_id,
    );
});

it("excludes shared projections while preserving transferred source history on private saves", async () => {
    const state = addDebt(empty(), {
        id: "source",
        person: "Bea",
        description: "Dinner",
        amount: 1000,
        direction: "lent",
    });
    const debt: SharedDebt = {
        id: "shared",
        creator_id: "owner",
        creditor: { id: "owner", display_name: "Ana", avatar: null },
        debtor: { id: "other", display_name: "Bea", avatar: null },
        description: "Dinner",
        amount: 1000,
        outstanding: 1000,
        status: "acknowledged",
        date: "2026-11-19",
        due_date: null,
        acknowledged_at: "2026-11-19T00:00:00Z",
        source_record_id: "source",
        source_linked_at: "2026-11-19T00:00:00Z",
        payments: [],
        created_at: "2026-11-19T00:00:00Z",
        updated_at: "2026-11-19T00:00:00Z",
    };
    let saved: AppState | undefined;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === "PUT") {
            saved = JSON.parse(String(init.body)).state;
            return response(state, 2);
        }
        if (String(input).includes("/debts?")) return Response.json([debt]);
        if (String(input).includes("/reminders?")) return Response.json([]);
        if (String(input).includes("/notifications?")) return Response.json([]);
        return response(state, 1, true);
    });
    const { result } = setup(fetcher);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.state.debts.map((d) => d.id)).toEqual([
        "linked-shared",
    ]);
    await act(async () => {
        await result.current.save(result.current.state);
    });
    expect(saved?.debts.map((d) => d.id)).toEqual(["source"]);
    expect(saved?.debts[0]).not.toHaveProperty("shared");
});

it("clears expired authentication on a 401 without publishing a blank ledger", async () => {
    const { result } = setup(async () =>
        Response.json(
            { status: 401, title: "Unauthenticated", type: "unauthenticated" },
            { status: 401 },
        ),
    );
    await waitFor(() => expect(native.auth.session.clear).toHaveBeenCalled());
    expect(result.current.ready).toBe(false);
});
