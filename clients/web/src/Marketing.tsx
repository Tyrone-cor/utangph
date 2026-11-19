import { useState } from "react";
import { Link } from "react-router";
import { Icon, Logo } from "./Icons";

export function BrandLink() {
    return (
        <Link className="public-brand" to="/" aria-label="UtangPH home">
            <Logo />
        </Link>
    );
}

export function SplitReceipt({
    interactive = false,
}: {
    interactive?: boolean;
}) {
    const [people, setPeople] = useState(4);
    return (
        <div className="split-receipt">
            <div className="receipt-heading">
                <span className="receipt-symbol">
                    <Icon name="coffee" size={24} />
                </span>
                <span>THE LITTLE THINGS ADD UP</span>
            </div>
            <h3>Friday merienda</h3>
            <p>A little catch-up. A shared bill.</p>
            <div className="receipt-total">
                <span>Total bill</span>
                <strong>
                    ₱1,280<span>.00</span>
                </strong>
            </div>
            <div className="receipt-split">
                <span>Split equally between</span>
                {interactive ? (
                    <div
                        className="split-picker"
                        role="group"
                        aria-label="Number of people"
                    >
                        {[2, 3, 4].map((count) => (
                            <button
                                type="button"
                                key={count}
                                aria-pressed={people === count}
                                onClick={() => setPeople(count)}
                            >
                                {count}
                                <span className="sr-only"> people</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <strong>4 friends</strong>
                )}
            </div>
            <div
                className="receipt-result"
                aria-live="polite"
                aria-atomic="true"
            >
                <span>
                    {people === 3
                        ? "Approx. per person"
                        : "Each person’s share"}
                </span>
                <strong>
                    {new Intl.NumberFormat("en-PH", {
                        style: "currency",
                        currency: "PHP",
                    }).format(1280 / people)}
                </strong>
            </div>
            <div className="receipt-bottom">
                <Icon name="check" size={16} />
                <span>
                    {people === 3
                        ? "2 × ₱426.67 + 1 × ₱426.66 = ₱1,280"
                        : "Every peso accounted for."}
                </span>
            </div>
            <span className="receipt-caption">
                ILLUSTRATIVE SPLIT ·{" "}
                {interactive ? "GIVE IT A TRY" : "MADE FOR MOMENTS LIKE THESE"}
            </span>
        </div>
    );
}
