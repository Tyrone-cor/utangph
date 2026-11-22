// @vitest-environment jsdom
import { pinTransport, unlockFixture } from "./pin-fixture";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { Session, createMemoryStorage } from "@untangph/auth";
import { AuthProvider } from "@untangph/auth/react";
import { BrowserRouter } from "react-router";
import { App } from "../src/App";
import { createDemoState, today } from "../src/finance";

function start() {
    const session = new Session(
        createMemoryStorage(),
        "https://api.example.test/v1",
        vi.fn(),
    );
    render(
        <AuthProvider session={session}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </AuthProvider>,
    );
}
const stored = () =>
    JSON.parse(localStorage.getItem("utangph.demo.v1") ?? "null");
beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, "", "/demo/dashboard");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});
describe("financial workspace journeys", () => {
    it.each([true, false])(
        "honors the in-app reminder preference (%s)",
        async (enabled) => {
            const state = createDemoState();
            state.reminders[0].date = today();
            state.profile.preferences = {
                ...state.profile.preferences,
                reminders: enabled,
            };
            localStorage.setItem("utangph.demo.v1", JSON.stringify(state));
            start();
            await screen.findByRole("heading", { name: /Joaquin/ });
            expect(
                stored().notifications.some(
                    (notification: { id: string }) =>
                        notification.id === `reminders-due-${today()}`,
                ),
            ).toBe(enabled);
            expect(stored().reminders[0].status).toBe("scheduled");
        },
    );
    it("opens an empty real account and persists the onboarding skip through the authenticated API", async () => {
        window.history.replaceState({}, "", "/login");
        const user = {
            id: "01JQATEST",
            name: "Jane Doe",
            email: "jane@example.test",
            has_pin: true,
            email_verified_at: null,
            created_at: null,
            updated_at: null,
        };
        const transport = vi.fn<typeof fetch>(async (url, options) => {
            const json = (data: unknown) =>
                new Response(JSON.stringify(data), {
                    headers: { "Content-Type": "application/json" },
                });
            if (String(url).endsWith("/auth/login"))
                return json({
                    data: user,
                    meta: { token: "qa-token", expires_at: null },
                });
            if (options?.method === "PUT") {
                const input = JSON.parse(String(options.body));
                return json({
                    data: { revision: input.revision + 1, state: input.state },
                });
            }
            return json({ data: { revision: 0, state: null } });
        });
        const session = new Session(
            createMemoryStorage(),
            "https://api.example.test/v1",
            pinTransport(transport),
        );
        render(
            <AuthProvider session={session}>
                <BrowserRouter>
                    <App />
                </BrowserRouter>
            </AuthProvider>,
        );
        fireEvent.change(await screen.findByLabelText("Email address"), {
            target: { value: user.email },
        });
        fireEvent.change(screen.getByLabelText("Password"), {
            target: { value: "secret-password" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        fireEvent.change(await screen.findByLabelText("Your 6-digit PIN"), {
            target: { value: "123456" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
        const dialog = await screen.findByRole("dialog");
        expect(screen.queryByText("₱3,450.00")).toBeNull();
        fireEvent.click(
            within(dialog).getByRole("button", { name: /explore on my own/ }),
        );
        await screen.findByText("Your workspace is ready.");
        const put = transport.mock.calls.find(
            ([, options]) => options?.method === "PUT",
        )!;
        const saved = JSON.parse(String(put[1]?.body));
        expect(saved.revision).toBe(0);
        expect(saved.state.debts).toEqual([]);
        expect(saved.state.profile.display_name).toBe("Jane");
        expect(new Headers(put[1]?.headers).get("Authorization")).toBe(
            "Bearer qa-token",
        );
        expect(localStorage.getItem("utangph.demo.v1")).toBeNull();
    });
    it("opens every primary page and preserves the demo balances", async () => {
        start();
        await screen.findByRole("heading", { name: /Joaquin/ });
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        for (const label of [
            "Utang Tracker",
            "Group Expenses",
            "Reminders",
            "Reports",
            "Dashboard",
        ])
            fireEvent.click(
                within(nav).getByRole("link", { name: new RegExp(label) }),
            );
        expect(screen.getByText("+₱2,600.00")).toBeTruthy();
        expect(
            screen.getByRole("button", { name: /Demo workspace/ }),
        ).toBeTruthy();
    });
    it("creates a debt and immediately updates the dashboard and saved ledger", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", { name: /Add utang Lend/ }),
        );
        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Who owes you?"), {
            target: { value: "Test Friend" },
        });
        fireEvent.change(within(dialog).getByLabelText("Amount (₱)"), {
            target: { value: "2000" },
        });
        fireEvent.change(within(dialog).getByLabelText("What was it for?"), {
            target: { value: "Laptop repair" },
        });
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Add utang" }),
        );
        await screen.findByText("Utang added successfully!");
        expect(stored().debts[0].person).toBe("Test Friend");
        expect(stored().debts[0].amount).toBe(200000);
        expect(screen.getByText("+₱4,600.00")).toBeTruthy();
    });
    it("records a partial payment and keeps the original obligation", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", {
                name: /Juan D.*Dinner at Jollibee/,
            }),
        );
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: "Record payment",
            }),
        );
        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Payment amount (₱)"), {
            target: { value: "100" },
        });
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Record payment" }),
        );
        await screen.findByText("Payment recorded. Balances updated.");
        const juan = stored().debts.find(
            (d: { id: string }) => d.id === "debt-juan",
        );
        expect(juan.amount).toBe(35000);
        expect(juan.payments[0].amount).toBe(10000);
        expect(juan.payments[0].status).toBe("confirmed");
        fireEvent.click(
            screen.getByRole("button", { name: "UtangPH dashboard" }),
        );
        expect(await screen.findByText("+₱2,500.00")).toBeTruthy();
    });
    it("shows an equal split live and saves all four receivables once", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", { name: /Split a bill Share/ }),
        );
        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Bill name"), {
            target: { value: "Barkada dinner" },
        });
        fireEvent.change(within(dialog).getByLabelText("Bill subtotal (₱)"), {
            target: { value: "1500" },
        });
        fireEvent.change(within(dialog).getByLabelText("Participant 2 name"), {
            target: { value: "Juan" },
        });
        for (const [i, name] of ["Maria", "Ana", "Pedro"].entries()) {
            fireEvent.click(
                within(dialog).getByRole("button", { name: "Add participant" }),
            );
            fireEvent.change(
                within(dialog).getByLabelText(`Participant ${i + 3} name`),
                { target: { value: name } },
            );
        }
        expect(
            within(dialog).getAllByText("₱300.00").length,
        ).toBeGreaterThanOrEqual(5);
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Save split bill" }),
        );
        await screen.findByText("Your bill has been split successfully.");
        const bill = stored().bills[0];
        expect(bill.result.total).toBe(150000);
        expect(
            stored().debts.filter(
                (d: { billId: string }) => d.billId === bill.id,
            ),
        ).toHaveLength(4);
    });
    it("searches records and opens the matching debt", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", { name: "Search everything" }),
        );
        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Global search"), {
            target: { value: "Jollibee" },
        });
        fireEvent.click(
            within(dialog).getByRole("button", { name: /Juan D./ }),
        );
        expect(
            within(screen.getByRole("dialog")).getByRole("heading", {
                name: "Juan D.",
            }),
        ).toBeTruthy();
    });
    it("creates a group without pretending invitations were sent", async () => {
        start();
        fireEvent.click(
            await screen.findByRole("button", {
                name: /Create a group For your people/,
            }),
        );
        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Group name"), {
            target: { value: "New roommates" },
        });
        fireEvent.change(within(dialog).getByLabelText("Member 2"), {
            target: { value: "Alex" },
        });
        expect(
            within(dialog).getByText(
                /Online invitations and shared account access are not yet available/,
            ),
        ).toBeTruthy();
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Create group" }),
        );
        await screen.findByText("Group created!");
        expect(stored().groups[0].members).toEqual(["You", "Alex"]);
    });
});
