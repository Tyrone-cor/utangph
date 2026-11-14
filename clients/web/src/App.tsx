import { useRef, useState } from "react";
import type { FormEvent, InputHTMLAttributes, ReactNode } from "react";
import { describeError } from "@untangph/auth";
import { useAuth } from "@untangph/auth/react";

type Mode = "login" | "register" | "forgot" | "reset";

function Mark({ className = "" }: { className?: string }) {
    return (
        <span className={`brand-mark ${className}`} aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none">
                <path
                    d="M9 8v13a9 9 0 0 0 18 0V8M18 8v13"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                />
            </svg>
        </span>
    );
}

function Arrow() {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
        >
            <path d="M4 12h15m-6-6 6 6-6 6" />
        </svg>
    );
}

function Field({
    label,
    ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
    return (
        <label className="block space-y-2 text-sm font-medium text-stone-700">
            <span>{label}</span>
            <input className="field" {...props} />
        </label>
    );
}

function Notice({
    children,
    error = false,
}: {
    children: ReactNode;
    error?: boolean;
}) {
    return (
        <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border p-4 text-sm leading-relaxed ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
        >
            {children}
        </div>
    );
}

export function App() {
    const { session, status, user, message, expiresAt } = useAuth();
    const [recovery] = useState(() => {
        const url = new URL(window.location.href);
        return {
            token: url.searchParams.get("token") ?? "",
            email: url.searchParams.get("email") ?? "",
        };
    });
    const [mode, setMode] = useState<Mode>(() =>
        window.location.pathname === "/reset-password" ? "reset" : "login",
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const registration = useRef<{ body: string; key: string } | null>(null);

    function changeMode(next: Mode) {
        setMode(next);
        setError("");
        setNotice("");
        setShowPassword(false);
        if (next !== "reset") window.history.replaceState({}, "", "/");
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const email = String(data.get("email") ?? "")
            .trim()
            .toLowerCase();
        const password = String(data.get("password") ?? "");
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (mode === "login") {
                await session.login({
                    email,
                    password,
                    device_name: "web-browser",
                });
            } else if (mode === "register") {
                const input = {
                    name: String(data.get("name") ?? "").trim(),
                    email,
                    password,
                    device_name: "web-browser",
                };
                const body = JSON.stringify(input);
                if (registration.current?.body !== body)
                    registration.current = { body, key: crypto.randomUUID() };
                await session.register(input, registration.current.key);
                registration.current = null;
            } else if (mode === "forgot") {
                const response = await session.api.auth.forgotPassword(email);
                setNotice(response.message);
            } else {
                await session.api.auth.resetPassword({
                    token: recovery.token,
                    email,
                    password,
                    password_confirmation: String(
                        data.get("password_confirmation") ?? "",
                    ),
                });
                changeMode("login");
                setNotice(
                    "Your password has been reset. Sign in with your new password.",
                );
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }

    async function accountAction(action: "refresh" | "verify" | "logout") {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (action === "refresh") {
                await session.refresh();
                setNotice("Your account is up to date.");
            }
            if (action === "verify") {
                await session.sendVerification();
                setNotice(
                    "Verification email sent. Check your inbox, then refresh your account.",
                );
            }
            if (action === "logout") {
                await session.logout();
                setMode("login");
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }

    const titles = {
        login: "Good to have you back.",
        register: "Make yourself at home.",
        forgot: "Let’s get you back in.",
        reset: "A fresh start.",
    };
    const descriptions = {
        login: "Sign in to your UntangPH account to pick up where you left off.",
        register: "Create an account. Your space will be ready in a moment.",
        forgot: "Enter your email and we’ll send you a link to reset your password.",
        reset: "Choose a new password to get back to your account.",
    };

    return (
        <div className="min-h-dvh bg-paper text-ink">
            <header className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-7 md:px-12">
                <a
                    href="/"
                    className="flex items-center gap-3 text-xl font-semibold tracking-tight"
                    aria-label="UntangPH home"
                >
                    <Mark />
                    Untang<span className="-ml-3 text-forest">PH</span>
                </a>
                <span className="flex items-center gap-2 text-xs font-medium tracking-wide text-stone-500">
                    <span className="size-1.5 rounded-full bg-forest" /> YOUR
                    SPACE, CONNECTED
                </span>
            </header>
            {status === "authenticated" && user ? (
                <main className="mx-auto max-w-5xl px-6 pb-20 pt-12 md:pt-20">
                    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
                        <div>
                            <p className="eyebrow mb-4">YOUR ACCOUNT</p>
                            <h1 className="font-display text-4xl tracking-tight md:text-6xl">
                                Welcome, {user.name.split(" ")[0]}.
                            </h1>
                            <p className="mt-4 text-stone-500">
                                A little space to keep everything connected.
                            </p>
                        </div>
                        <button
                            disabled={busy}
                            className="button-secondary"
                            onClick={() => void accountAction("logout")}
                        >
                            Sign out <Arrow />
                        </button>
                    </div>
                    <div className="mb-6 space-y-3">
                        {error && <Notice error>{error}</Notice>}
                        {notice && <Notice>{notice}</Notice>}
                    </div>
                    <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white">
                        <div className="flex items-center gap-5 border-b border-stone-100 p-7 md:p-9">
                            <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-sage font-display text-3xl text-forest">
                                {user.name[0]?.toUpperCase()}
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-xl font-semibold">
                                    {user.name}
                                </h2>
                                <p className="mt-1 break-all text-stone-500">
                                    {user.email}
                                </p>
                            </div>
                        </div>
                        <dl className="grid gap-8 p-7 sm:grid-cols-2 md:p-9">
                            <div>
                                <dt className="eyebrow">EMAIL STATUS</dt>
                                <dd className="mt-3">
                                    <span
                                        className={`rounded-full px-3 py-1.5 text-sm ${user.email_verified_at ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}
                                    >
                                        {user.email_verified_at
                                            ? "Verified"
                                            : "Verification pending"}
                                    </span>
                                </dd>
                            </div>
                            <div>
                                <dt className="eyebrow">MEMBER SINCE</dt>
                                <dd className="mt-3">
                                    {user.created_at
                                        ? new Date(
                                              user.created_at,
                                          ).toLocaleDateString(undefined, {
                                              month: "long",
                                              day: "numeric",
                                              year: "numeric",
                                          })
                                        : "—"}
                                </dd>
                            </div>
                        </dl>
                        <div className="flex flex-wrap gap-3 border-t border-stone-100 bg-stone-50/70 p-7 md:px-9">
                            <button
                                className="button-primary"
                                disabled={busy}
                                onClick={() => void accountAction("refresh")}
                            >
                                {busy ? "Please wait…" : "Refresh account"}{" "}
                                <Arrow />
                            </button>
                            {!user.email_verified_at && (
                                <button
                                    className="button-secondary"
                                    disabled={busy}
                                    onClick={() => void accountAction("verify")}
                                >
                                    Resend verification email
                                </button>
                            )}
                        </div>
                    </section>
                    <p className="mt-6 text-sm text-stone-500">
                        {expiresAt
                            ? `This session ends at ${new Date(expiresAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}.`
                            : "You’re signed in."}{" "}
                        Refreshing this browser page will ask you to sign in
                        again.
                    </p>
                </main>
            ) : (
                <main className="mx-auto grid max-w-[1440px] px-6 pb-8 md:px-12 lg:min-h-[calc(100dvh-112px)] lg:grid-cols-[1.06fr_1fr] lg:gap-16">
                    <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden rounded-[2rem] bg-forest p-12 text-white lg:flex xl:p-16">
                        <div className="relative z-10">
                            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs tracking-wide">
                                <span className="size-1.5 rounded-full bg-lime" />{" "}
                                A LITTLE MORE CONNECTED
                            </span>
                            <h2 className="mt-10 max-w-sm font-display text-[4.5rem] leading-[1.06] tracking-[-0.04em]">
                                Your space.
                                <br />
                                <span className="text-lime">
                                    Wherever
                                    <br />
                                    life takes you.
                                </span>
                            </h2>
                        </div>
                        <div className="connection-art" aria-hidden="true">
                            <div className="orbit orbit-one" />
                            <div className="orbit orbit-two" />
                            <div className="orbit orbit-three" />
                            <div className="orbit-center">
                                <Mark />
                            </div>
                            <span className="orbit-dot dot-one" />
                            <span className="orbit-dot dot-two" />
                        </div>
                        <p className="relative z-10 max-w-xs text-sm leading-7 text-emerald-50/65">
                            One account. A familiar place.
                            <br />
                            At your desk, or on the move.
                        </p>
                    </aside>
                    <section className="flex flex-col justify-center py-12 lg:px-2 xl:px-12">
                        <div className="mx-auto w-full max-w-md">
                            {status === "loading" ? (
                                <p role="status" className="text-stone-500">
                                    Getting your space ready…
                                </p>
                            ) : (
                                <>
                                    <p className="eyebrow mb-5">
                                        {mode === "register"
                                            ? "WELCOME TO UNTANGPH"
                                            : mode === "forgot" ||
                                                mode === "reset"
                                              ? "ACCOUNT RECOVERY"
                                              : "WELCOME BACK"}
                                    </p>
                                    <h1 className="font-display text-[2.7rem] leading-tight tracking-[-0.035em]">
                                        {titles[mode]}
                                    </h1>
                                    <p className="mb-8 mt-4 max-w-sm text-[15px] leading-7 text-stone-500">
                                        {descriptions[mode]}
                                    </p>
                                    <div className="mb-5 space-y-3">
                                        {message && <Notice>{message}</Notice>}
                                        {error && (
                                            <Notice error>{error}</Notice>
                                        )}
                                        {notice && <Notice>{notice}</Notice>}
                                    </div>
                                    {mode === "reset" &&
                                    (!recovery.token || !recovery.email) ? (
                                        <div className="space-y-5">
                                            <Notice error>
                                                This reset link is incomplete.
                                                Request a new link to continue.
                                            </Notice>
                                            <button
                                                className="button-primary w-full"
                                                onClick={() =>
                                                    changeMode("forgot")
                                                }
                                            >
                                                Request a new link <Arrow />
                                            </button>
                                        </div>
                                    ) : (
                                        <form
                                            key={mode}
                                            onSubmit={(event) =>
                                                void submit(event)
                                            }
                                            className="space-y-5"
                                        >
                                            <fieldset
                                                disabled={busy}
                                                className="space-y-5"
                                            >
                                                {mode === "register" && (
                                                    <Field
                                                        label="Your name"
                                                        name="name"
                                                        autoComplete="name"
                                                        placeholder="Juan Dela Cruz"
                                                        required
                                                        maxLength={255}
                                                    />
                                                )}
                                                <Field
                                                    label="Email address"
                                                    name="email"
                                                    type="email"
                                                    autoComplete="email"
                                                    placeholder="you@example.com"
                                                    required
                                                    defaultValue={
                                                        mode === "reset"
                                                            ? recovery.email
                                                            : undefined
                                                    }
                                                    readOnly={mode === "reset"}
                                                    maxLength={255}
                                                />
                                                {mode !== "forgot" && (
                                                    <div className="relative">
                                                        <Field
                                                            label={
                                                                mode === "reset"
                                                                    ? "New password"
                                                                    : "Password"
                                                            }
                                                            name="password"
                                                            type={
                                                                showPassword
                                                                    ? "text"
                                                                    : "password"
                                                            }
                                                            autoComplete={
                                                                mode === "login"
                                                                    ? "current-password"
                                                                    : "new-password"
                                                            }
                                                            placeholder="Enter your password"
                                                            required
                                                            minLength={
                                                                mode === "login"
                                                                    ? 1
                                                                    : 8
                                                            }
                                                            maxLength={255}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setShowPassword(
                                                                    !showPassword,
                                                                )
                                                            }
                                                            aria-label={
                                                                showPassword
                                                                    ? "Hide password"
                                                                    : "Show password"
                                                            }
                                                            className="absolute right-4 top-[43px] text-xs font-medium text-stone-500"
                                                        >
                                                            {showPassword
                                                                ? "Hide"
                                                                : "Show"}
                                                        </button>
                                                    </div>
                                                )}
                                                {mode === "register" && (
                                                    <p className="text-xs leading-5 text-stone-500">
                                                        Use at least 8
                                                        characters for your
                                                        password.
                                                    </p>
                                                )}
                                                {mode === "reset" && (
                                                    <Field
                                                        label="Confirm new password"
                                                        name="password_confirmation"
                                                        type="password"
                                                        autoComplete="new-password"
                                                        required
                                                        minLength={8}
                                                        maxLength={255}
                                                    />
                                                )}
                                                {mode === "login" && (
                                                    <div className="flex justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                changeMode(
                                                                    "forgot",
                                                                )
                                                            }
                                                            className="text-sm font-medium text-forest hover:underline"
                                                        >
                                                            Forgot password?
                                                        </button>
                                                    </div>
                                                )}
                                                <button
                                                    type="submit"
                                                    className="button-primary w-full justify-between"
                                                    disabled={busy}
                                                >
                                                    {busy
                                                        ? "Please wait…"
                                                        : {
                                                              login: "Sign in",
                                                              register:
                                                                  "Create account",
                                                              forgot: "Send reset link",
                                                              reset: "Reset password",
                                                          }[mode]}
                                                    <Arrow />
                                                </button>
                                            </fieldset>
                                        </form>
                                    )}
                                    <p className="mt-7 text-center text-sm text-stone-500">
                                        {mode === "login"
                                            ? "New around here? "
                                            : mode === "register"
                                              ? "Already have an account? "
                                              : "Remember your password? "}
                                        <button
                                            disabled={busy}
                                            className="font-semibold text-forest hover:underline"
                                            onClick={() =>
                                                changeMode(
                                                    mode === "login"
                                                        ? "register"
                                                        : "login",
                                                )
                                            }
                                        >
                                            {mode === "login"
                                                ? "Create an account"
                                                : "Sign in"}
                                        </button>
                                    </p>
                                    <div className="mt-10 flex items-center justify-center gap-2 border-t border-stone-200 pt-6 text-xs text-stone-400">
                                        <svg
                                            aria-hidden="true"
                                            className="size-3.5"
                                            viewBox="0 0 16 16"
                                            fill="none"
                                            stroke="currentColor"
                                        >
                                            <rect
                                                x="3"
                                                y="7"
                                                width="10"
                                                height="7"
                                                rx="2"
                                            />
                                            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
                                        </svg>
                                        Your account, thoughtfully protected.
                                    </div>
                                </>
                            )}
                        </div>
                        <footer className="mx-auto mt-12 text-xs text-stone-400 lg:mt-16">
                            © {new Date().getFullYear()} UntangPH
                        </footer>
                    </section>
                </main>
            )}
        </div>
    );
}
