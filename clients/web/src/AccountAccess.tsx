import { useEffect, useRef, useState } from "react";
import type { FormEvent, InputHTMLAttributes, ReactNode } from "react";
import { describeError, pinError } from "@untangph/auth";
import { PinField } from "./PinSecurity";
import { useAuth } from "@untangph/auth/react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { Icon } from "./Icons";
import { BrandLink, SplitReceipt } from "./Marketing";
import { Avatar } from "./Avatar";
import { useWorkspaceAvatar } from "./profilePhoto";

type Mode = "login" | "register" | "forgot" | "reset";

function Field({
    label,
    ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
    return (
        <label className="access-field">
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
            className={`access-notice ${error ? "is-error" : ""}`}
        >
            {children}
        </div>
    );
}

export function AccountAccess() {
    const { session, status, user, message, expiresAt, pinStatus } = useAuth();
    const workspaceAvatar = useWorkspaceAvatar(
        session.api,
        pinStatus === "unlocked" ? user?.id : undefined,
    );
    const location = useLocation();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const recovery = {
        token: params.get("token") ?? "",
        email: params.get("email") ?? "",
    };
    const mode: Mode =
        location.pathname === "/register"
            ? "register"
            : location.pathname === "/forgot-password"
              ? "forgot"
              : location.pathname === "/reset-password"
                ? "reset"
                : "login";
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [pinStep, setPinStep] = useState(false);
    const [pin, setPin] = useState("");
    const [pinConfirmation, setPinConfirmation] = useState("");
    const registration = useRef<{ body: string; key: string } | null>(null);
    const titles = {
        login: "Welcome back.",
        register: "Your corner of clarity.",
        forgot: "Let’s get you back in.",
        reset: "A fresh start.",
    };
    const descriptions = {
        login: "Your people, your plans, your pesos. Pick up right where you left off.",
        register:
            "Keep your shared expenses in order, and your head a little clearer.",
        forgot: "It happens. Enter your email and we’ll send you a link to reset your password.",
        reset: "Choose a new password. A little peace of mind is just a moment away.",
    };

    useEffect(() => {
        setError("");
        setNotice(
            typeof location.state?.notice === "string"
                ? location.state.notice
                : "",
        );
        setShowPassword(false);
        setPinStep(false);
        setPin("");
        setPinConfirmation("");
        document.title = `${{ login: "Sign in", register: "Create an account", forgot: "Forgot password", reset: "Reset password" }[mode]} — UtangPH`;
        window.scrollTo(0, 0);
    }, [location.key, location.state?.notice, mode]);

    function changeMode(next: Mode) {
        setError("");
        setNotice("");
        setShowPassword(false);
        navigate(
            {
                login: "/login",
                register: "/register",
                forgot: "/forgot-password",
                reset: "/reset-password",
            }[next],
            { state: { returnTo: location.state?.returnTo } },
        );
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        if (mode === "register" && !pinStep) {
            setPinStep(true);
            setError("");
            return;
        }
        if (mode === "register") {
            const invalid = pinError(pin, pinConfirmation);
            if (invalid) {
                setError(invalid);
                return;
            }
        }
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
                    pin,
                    pin_confirmation: pinConfirmation,
                    device_name: "web-browser",
                };
                const body = JSON.stringify(input);
                if (registration.current?.body !== body)
                    registration.current = { body, key: crypto.randomUUID() };
                await session.register(input, registration.current.key);
                registration.current = null;
                setPin("");
                setPinConfirmation("");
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
                await session.clear();
                navigate("/login", {
                    replace: true,
                    state: {
                        notice: "Your password has been reset. Sign in with your new password.",
                    },
                });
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
                    "Verification email sent. Check your inbox for the next step.",
                );
            }
            if (action === "logout") {
                await session.logout();
                changeMode("login");
            }
        } catch (failure) {
            setError(describeError(failure));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="public-site access-page">
            <a className="public-skip" href="#account-main">
                Skip to content
            </a>
            <header className="public-header public-container">
                <BrandLink />
                <Link className="access-home-link" to="/">
                    <Icon name="arrowLeft" size={16} /> Back to home
                </Link>
            </header>
            {status === "authenticated" && user && mode !== "reset" ? (
                <main
                    id="account-main"
                    className="access-account public-container"
                >
                    <p className="public-kicker">YOUR ACCOUNT</p>
                    <h1>
                        Welcome,{" "}
                        {(user.public_display_name || user.name).split(" ")[0]}.
                    </h1>
                    <p>A little space to keep everything connected.</p>
                    {error && <Notice error>{error}</Notice>}
                    {notice && <Notice>{notice}</Notice>}
                    <section className="access-account-card">
                        <Avatar
                            name={user.public_display_name || user.name}
                            src={workspaceAvatar ?? user.public_avatar}
                            className="account-initial"
                        />
                        <div>
                            <h2>{user.public_display_name || user.name}</h2>
                            <p>{user.email}</p>
                        </div>
                        <dl>
                            <div>
                                <dt>Email status</dt>
                                <dd>
                                    {user.email_verified_at
                                        ? "Verified"
                                        : "Verification pending"}
                                </dd>
                            </div>
                            <div>
                                <dt>Member since</dt>
                                <dd>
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
                        <div className="account-actions">
                            <button
                                className="public-button"
                                disabled={busy}
                                onClick={() => void accountAction("refresh")}
                            >
                                {busy ? "Please wait…" : "Refresh account"}
                                <Icon name="arrow" size={18} />
                            </button>
                            {!user.email_verified_at && (
                                <button
                                    className="public-button public-button-outline"
                                    disabled={busy}
                                    onClick={() => void accountAction("verify")}
                                >
                                    Resend verification email
                                </button>
                            )}
                            <button
                                className="public-text-link"
                                disabled={busy}
                                onClick={() => void accountAction("logout")}
                            >
                                Sign out <Icon name="logout" size={17} />
                            </button>
                        </div>
                    </section>
                    <p className="access-session-note">
                        {expiresAt
                            ? `This session ends on ${new Date(expiresAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`
                            : "You’re signed in."}{" "}
                        Your session survives browser restarts until it expires.
                    </p>
                </main>
            ) : (
                <main
                    id="account-main"
                    className="access-layout public-container"
                >
                    <aside
                        className="access-story"
                        aria-label="A little more peace of mind"
                    >
                        <div className="access-story-heading">
                            <p className="public-kicker">
                                A LITTLE LESS AWKWARD.
                            </p>
                            <h2>
                                Keep the good times.
                                <br />
                                <em>Split the little things.</em>
                            </h2>
                            <p>
                                For your people, your plans, and every
                                <br className="desktop-break" /> “bayaran kita
                                mamaya.”
                            </p>
                        </div>
                        <div className="access-receipt">
                            <span className="access-handwritten">
                                Good company.
                                <br />
                                Clear shares.
                                <svg
                                    viewBox="0 0 55 55"
                                    fill="none"
                                    aria-hidden="true"
                                >
                                    <path
                                        d="M5 5c35-2 38 15 26 38m-5-11 4 14 14-5"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                            </span>
                            <SplitReceipt />
                        </div>
                        <div className="access-story-bottom">
                            <span className="access-story-icon">
                                <Icon name="heart" size={18} />
                            </span>
                            <p>
                                Less keeping score.
                                <br />
                                <strong>More making memories.</strong>
                            </p>
                            <span className="access-story-number">₱</span>
                        </div>
                    </aside>
                    <section className="access-form-section">
                        <div className="access-form-inner">
                            {mode === "forgot" || mode === "reset" ? (
                                <button
                                    className="access-back public-text-link"
                                    disabled={busy}
                                    onClick={() => changeMode("login")}
                                >
                                    <Icon name="arrowLeft" size={15} /> Back to
                                    sign in
                                </button>
                            ) : (
                                <p className="public-kicker">
                                    {mode === "register"
                                        ? "MAKE YOURSELF AT HOME."
                                        : "YOUR LITTLE CORNER OF CLARITY."}
                                </p>
                            )}
                            <h1>{titles[mode]}</h1>
                            <p className="access-description">
                                {descriptions[mode]}
                            </p>
                            {status === "loading" ? (
                                <p role="status">Getting your space ready…</p>
                            ) : (
                                <>
                                    <div className="access-notices">
                                        {message && <Notice>{message}</Notice>}
                                        {error && (
                                            <Notice error>{error}</Notice>
                                        )}
                                        {notice && <Notice>{notice}</Notice>}
                                    </div>
                                    {mode === "reset" &&
                                    (!recovery.token || !recovery.email) ? (
                                        <div className="access-invalid">
                                            <Notice error>
                                                This reset link is incomplete.
                                                Request a new link to continue.
                                            </Notice>
                                            <button
                                                className="public-button"
                                                onClick={() =>
                                                    changeMode("forgot")
                                                }
                                            >
                                                Request a new link{" "}
                                                <Icon name="arrow" size={18} />
                                            </button>
                                        </div>
                                    ) : (
                                        <form
                                            key={mode}
                                            onSubmit={(event) =>
                                                void submit(event)
                                            }
                                        >
                                            <fieldset
                                                disabled={busy}
                                                className="access-fields"
                                            >
                                                {mode === "register" && (
                                                    <p className="access-password-hint">
                                                        Step{" "}
                                                        {pinStep
                                                            ? "2 of 2 · Secure your account"
                                                            : "1 of 2 · Your account"}
                                                    </p>
                                                )}
                                                <div
                                                    hidden={
                                                        mode === "register" &&
                                                        pinStep
                                                    }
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
                                                        readOnly={
                                                            mode === "reset"
                                                        }
                                                        maxLength={255}
                                                    />
                                                    {mode !== "forgot" && (
                                                        <div className="access-password">
                                                            <Field
                                                                label={
                                                                    mode ===
                                                                    "reset"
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
                                                                    mode ===
                                                                    "login"
                                                                        ? "current-password"
                                                                        : "new-password"
                                                                }
                                                                placeholder={
                                                                    mode ===
                                                                    "register"
                                                                        ? "Create a strong password"
                                                                        : "Enter your password"
                                                                }
                                                                required
                                                                minLength={
                                                                    mode ===
                                                                    "login"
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
                                                                aria-pressed={
                                                                    showPassword
                                                                }
                                                            >
                                                                {showPassword
                                                                    ? "Hide"
                                                                    : "Show"}
                                                            </button>
                                                        </div>
                                                    )}
                                                    {mode === "register" && (
                                                        <p className="access-password-hint">
                                                            At least 8
                                                            characters. Make it
                                                            something only you
                                                            know.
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
                                                        <div className="access-forgot">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    changeMode(
                                                                        "forgot",
                                                                    )
                                                                }
                                                            >
                                                                Forgot password?
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                {mode === "register" &&
                                                    pinStep && (
                                                        <>
                                                            <p>
                                                                Create a 6-digit
                                                                PIN. You’ll
                                                                enter it
                                                                whenever you
                                                                open UtangPH.
                                                            </p>
                                                            <PinField
                                                                label="Create your 6-digit PIN"
                                                                value={pin}
                                                                onChange={
                                                                    setPin
                                                                }
                                                                autoFocus
                                                            />
                                                            <PinField
                                                                label="Confirm your PIN"
                                                                value={
                                                                    pinConfirmation
                                                                }
                                                                onChange={
                                                                    setPinConfirmation
                                                                }
                                                            />
                                                            <button
                                                                type="button"
                                                                className="text-button"
                                                                onClick={() => {
                                                                    setPinStep(
                                                                        false,
                                                                    );
                                                                    setPin("");
                                                                    setPinConfirmation(
                                                                        "",
                                                                    );
                                                                }}
                                                            >
                                                                Back to account
                                                                details
                                                            </button>
                                                        </>
                                                    )}
                                                <button
                                                    type="submit"
                                                    className="public-button access-submit"
                                                    disabled={busy}
                                                >
                                                    {busy
                                                        ? "Please wait…"
                                                        : {
                                                              login: "Sign in",
                                                              register: pinStep
                                                                  ? "Create account"
                                                                  : "Continue to PIN setup",
                                                              forgot: "Send reset link",
                                                              reset: "Reset password",
                                                          }[mode]}
                                                    <Icon
                                                        name="arrow"
                                                        size={18}
                                                    />
                                                </button>
                                            </fieldset>
                                        </form>
                                    )}
                                    <p className="access-switch">
                                        {mode === "login"
                                            ? "New around here? "
                                            : mode === "register"
                                              ? "Already have an account? "
                                              : "Remember your password? "}
                                        <button
                                            disabled={busy}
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
                                    {(mode === "login" ||
                                        mode === "register") && (
                                        <div className="access-demo">
                                            <span className="access-demo-divider">
                                                OR TAKE A LOOK AROUND
                                            </span>
                                            <Link
                                                className="public-button public-button-outline"
                                                to="/demo/dashboard"
                                            >
                                                <Icon
                                                    name="arrowUpRight"
                                                    size={17}
                                                />{" "}
                                                Try the demo
                                            </Link>
                                            <p>
                                                A ready-to-explore workspace. No
                                                sign-up needed.
                                            </p>
                                        </div>
                                    )}
                                    <p className="access-security">
                                        <Icon name="lock" size={13} /> Your
                                        records. Your peace of mind.
                                    </p>
                                </>
                            )}
                        </div>
                    </section>
                </main>
            )}
            <footer className="access-footer public-container">
                <span>© {new Date().getFullYear()} UtangPH</span>
                <span>Split bills. Track utang. Walang limutan.</span>
            </footer>
        </div>
    );
}
