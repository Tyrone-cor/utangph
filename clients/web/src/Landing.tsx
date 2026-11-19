import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@untangph/auth/react";
import { Icon } from "./Icons";
import { BrandLink, SplitReceipt } from "./Marketing";

const questions = [
    {
        question: "Can I try it before creating an account?",
        answer: "Absolutely. The demo opens Joaquin’s sample workspace with debts, group expenses, and payments already added. Explore the dashboard, split a bill, or record a payment. Demo changes stay in this browser and are separate from your own account.",
    },
    {
        question:
            "Can I split a bill when everyone ordered something different?",
        answer: "Yes. Split equally, enter custom amounts, use percentages, or assign receipt items to different people. You can also include fees and discounts, and record who paid the original bill.",
    },
    {
        question: "Does UtangPH send reminders or move money?",
        answer: "You prepare a reminder, copy the message, and send it through your preferred app. UtangPH keeps a record of payments you enter, including GCash, Maya, bank transfers, and cash. It does not transfer money or automatically message your friends.",
    },
    {
        question: "Who can see my records?",
        answer: "Your signed-in workspace is private to your account. Groups help organize your own records; they do not create shared accounts or automatically invite other people. You can export your payment history as CSV and download your workspace from Settings.",
    },
];

export function Landing() {
    const { status } = useAuth();
    const location = useLocation();
    const accountUrl = status === "authenticated" ? "/dashboard" : "/register";
    const accountLabel =
        status === "authenticated"
            ? "Open your dashboard"
            : "Create your account";
    useEffect(() => {
        document.title = "UtangPH — Good friends. Clear balances.";
        if (location.hash)
            document.getElementById(location.hash.slice(1))?.scrollIntoView();
        else window.scrollTo(0, 0);
    }, [location.hash]);

    return (
        <div className="public-site landing">
            <a className="public-skip" href="#main">
                Skip to content
            </a>
            <header className="public-header public-container">
                <BrandLink />
                <nav className="landing-nav" aria-label="Website navigation">
                    <a href="#how-it-works">How it works</a>
                    <a href="#inside">Take a look</a>
                    <a href="#questions">FAQs</a>
                </nav>
                <div className="public-header-actions">
                    <Link
                        className="public-signin"
                        to={
                            status === "authenticated" ? "/dashboard" : "/login"
                        }
                    >
                        {status === "authenticated"
                            ? "My dashboard"
                            : "Sign in"}
                    </Link>
                    <Link
                        className="public-button public-button-small"
                        to="/demo/dashboard"
                    >
                        Try the demo <Icon name="arrowUpRight" size={16} />
                    </Link>
                </div>
            </header>
            <main id="main">
                <section
                    className="landing-hero public-container"
                    aria-labelledby="hero-title"
                >
                    <div className="public-kicker">
                        <span /> SMALL SHARES. LIGHTER DAYS.
                    </div>
                    <h1 id="hero-title">
                        Good friends.
                        <br />
                        <em>Clear balances.</em>
                        <svg
                            className="hero-flourish"
                            viewBox="0 0 64 70"
                            fill="none"
                            aria-hidden="true"
                        >
                            <path
                                d="m15 35 28-9M20 17 29 4M25 50l22 8"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />
                        </svg>
                    </h1>
                    <p className="hero-description">
                        From the barkada trip to the “ako muna.”
                        <br className="desktop-break" /> Split bills, track
                        utang, and keep the good vibes going.
                    </p>
                    <div className="hero-actions">
                        <Link className="public-button" to={accountUrl}>
                            {accountLabel} <Icon name="arrow" size={18} />
                        </Link>
                        <Link
                            className="public-button public-button-outline"
                            to="/demo/dashboard"
                        >
                            <span className="play-icon" aria-hidden="true">
                                ▷
                            </span>{" "}
                            Explore the live demo
                        </Link>
                    </div>
                    <p className="hero-note">
                        A little look around? The demo needs no sign-up.
                    </p>
                    <figure className="hero-preview" id="inside">
                        <div className="preview-note">
                            A place for every peso.
                            <svg
                                viewBox="0 0 50 45"
                                fill="none"
                                aria-hidden="true"
                            >
                                <path
                                    d="M5 3c28 0 37 12 28 31m-8-9 7 12 12-6"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </div>
                        <div className="preview-window">
                            <div className="preview-toolbar">
                                <span
                                    className="window-dots"
                                    aria-hidden="true"
                                >
                                    <i />
                                    <i />
                                    <i />
                                </span>
                                <span>
                                    <Icon name="lock" size={11} /> Your UtangPH
                                    dashboard
                                </span>
                                <span className="preview-demo-label">
                                    DEMO WORKSPACE
                                </span>
                            </div>
                            <Link
                                to="/demo/dashboard"
                                className="dashboard-image-link"
                                aria-label="Explore the dashboard in the live demo"
                            >
                                <img
                                    src="/images/demo-dashboard.png"
                                    alt="The actual UtangPH demo dashboard, with outstanding balances, recent transactions, group expenses, and upcoming reminders."
                                    width="1440"
                                    height="1020"
                                    fetchPriority="high"
                                />
                            </Link>
                        </div>
                        <figcaption>
                            <span>
                                <span className="live-dot" /> THE REAL APP, WITH
                                SAMPLE RECORDS
                            </span>
                            <Link to="/demo/dashboard">
                                Go on, have a look{" "}
                                <Icon name="arrowUpRight" size={15} />
                            </Link>
                        </figcaption>
                    </figure>
                </section>

                <section
                    className="landing-moments public-container"
                    id="how-it-works"
                    aria-labelledby="moments-title"
                >
                    <div className="section-intro">
                        <p className="public-kicker">
                            LIFE HAPPENS. KEEP IT SIMPLE.
                        </p>
                        <h2 id="moments-title">
                            For every <em>“ako muna.”</em>
                        </h2>
                        <p>
                            Big plans, small favors, everyday expenses.
                            <br />
                            Give them all a little breathing room.
                        </p>
                    </div>
                    <div className="moments-grid">
                        {[
                            {
                                number: "01",
                                icon: "coins",
                                title: "Remember the little utang.",
                                text: "Keep track of what you lent and what you borrowed. See what’s paid, what’s partial, and what’s still due.",
                            },
                            {
                                number: "02",
                                icon: "groups",
                                title: "Share the bill. Keep it fair.",
                                text: "For your next beach trip, shared apartment, or Friday dinner. Give every expense a group and every person a share.",
                            },
                            {
                                number: "03",
                                icon: "bell",
                                title: "Find the words to follow up.",
                                text: "Prepare a friendly Taglish reminder, copy it, and send it your way. A little nudge, with a little less awkwardness.",
                            },
                        ].map((item) => (
                            <article className="moment" key={item.number}>
                                <div className="moment-top">
                                    <Icon name={item.icon} size={26} />
                                    <span>{item.number}</span>
                                </div>
                                <h3>{item.title}</h3>
                                <p>{item.text}</p>
                            </article>
                        ))}
                    </div>
                </section>

                <section
                    className="landing-split"
                    aria-labelledby="split-title"
                >
                    <div className="public-container split-section-inner">
                        <div className="split-copy">
                            <p className="public-kicker">
                                LESS MENTAL MATH. MORE MERIENDA.
                            </p>
                            <h2 id="split-title">
                                You get the coffee.
                                <br />
                                <em>We’ll get the math.</em>
                            </h2>
                            <p>
                                Somebody covered the bill. Somebody only had a
                                drink. Split it the way it actually happened,
                                down to the last centavo.
                            </p>
                            <ul className="public-checklist">
                                <li>
                                    <Icon name="check" size={17} /> Equal,
                                    custom, percentage, or by item
                                </li>
                                <li>
                                    <Icon name="check" size={17} /> Fees and
                                    discounts included
                                </li>
                                <li>
                                    <Icon name="check" size={17} /> Partial
                                    payments, properly accounted for
                                </li>
                            </ul>
                            <Link
                                className="public-text-link"
                                to="/demo/groups"
                            >
                                Explore group expenses{" "}
                                <Icon name="arrow" size={18} />
                            </Link>
                        </div>
                        <div className="landing-receipt-wrap">
                            <span className="receipt-side-note">
                                Your share?
                                <br />
                                Right here.
                            </span>
                            <SplitReceipt interactive />
                        </div>
                    </div>
                </section>

                <section
                    className="landing-records public-container"
                    aria-labelledby="records-title"
                >
                    <div className="records-example">
                        <div className="example-label">
                            <span className="live-dot" /> A LITTLE CLARITY
                        </div>
                        <div className="example-transaction">
                            <span className="example-avatar">JD</span>
                            <div>
                                <strong>Juan D.</strong>
                                <span>Dinner at Jollibee</span>
                            </div>
                            <span className="example-amount">
                                ₱250.00<small>To collect</small>
                            </span>
                        </div>
                        <div className="example-message">
                            <Icon name="bell" size={19} />
                            <p>
                                Hi Juan! Friendly reminder lang sa ₱250 for
                                dinner. Salamat! 🙂
                            </p>
                        </div>
                        <div className="example-footnote">
                            <Icon name="copy" size={14} /> Prepare it. Copy it.
                            Send it your way.
                        </div>
                        <span className="records-example-caption">
                            ILLUSTRATIVE REMINDER · YOU CHOOSE WHEN TO SEND
                        </span>
                    </div>
                    <div className="records-copy">
                        <p className="public-kicker">
                            A RECORD, NOT A GUESSING GAME.
                        </p>
                        <h2 id="records-title">
                            Less “magkano nga?”
                            <br />
                            <em>More peace of mind.</em>
                        </h2>
                        <p>
                            Know what’s outstanding at a glance. Record
                            repayments through GCash, Maya, bank transfer, or
                            cash, and keep the history in one place.
                        </p>
                        <Link className="public-text-link" to="/demo/utang">
                            Take a look at the tracker{" "}
                            <Icon name="arrow" size={18} />
                        </Link>
                    </div>
                </section>

                <div className="landing-privacy public-container">
                    <Icon name="shield" size={30} />
                    <div>
                        <h3>Your records. On your terms.</h3>
                        <p>
                            A private workspace for your own bookkeeping, with
                            CSV exports and a full data download whenever you
                            need them.
                        </p>
                    </div>
                    <Link to="/demo/settings">
                        Explore settings <Icon name="arrowUpRight" size={17} />
                    </Link>
                </div>

                <section
                    className="landing-faq public-container"
                    id="questions"
                    aria-labelledby="faq-title"
                >
                    <div>
                        <p className="public-kicker">
                            A FEW THINGS YOU MIGHT WONDER.
                        </p>
                        <h2 id="faq-title">
                            Glad you <em>asked.</em>
                        </h2>
                        <p>
                            Get to know your new little
                            <br className="desktop-break" /> corner of clarity.
                        </p>
                    </div>
                    <div className="faq-list">
                        {questions.map(({ question, answer }) => (
                            <details key={question}>
                                <summary>
                                    {question}
                                    <Icon name="plus" size={19} />
                                </summary>
                                <p>{answer}</p>
                            </details>
                        ))}
                    </div>
                </section>

                <section
                    className="landing-final"
                    aria-labelledby="final-title"
                >
                    <div className="public-container">
                        <p className="public-kicker">
                            KEEP THE MEMORIES. SORT THE MONEY.
                        </p>
                        <h2 id="final-title">
                            Money sorted.
                            <br />
                            <em>Barkada intact.</em>
                        </h2>
                        <p>
                            A little less to keep in your head.
                            <br />A little more room for the good stuff.
                        </p>
                        <div className="hero-actions">
                            <Link className="public-button" to={accountUrl}>
                                {accountLabel} <Icon name="arrow" size={18} />
                            </Link>
                            <Link
                                className="public-text-link"
                                to="/demo/dashboard"
                            >
                                Try the demo first{" "}
                                <Icon name="arrowUpRight" size={18} />
                            </Link>
                        </div>
                    </div>
                </section>
            </main>
            <footer className="public-footer public-container">
                <BrandLink />
                <p>Split bills. Track utang. Walang limutan.</p>
                <span>© {new Date().getFullYear()} UtangPH</span>
                <a href="#main">
                    Back to top <Icon name="up" size={14} />
                </a>
            </footer>
        </div>
    );
}
