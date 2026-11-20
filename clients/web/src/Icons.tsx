import { useId, type CSSProperties } from "react";

import { paths } from "../../shared/icons";

export function Icon({
    name,
    size = 20,
    className = "",
    style,
}: {
    name: string;
    size?: number;
    className?: string;
    style?: CSSProperties;
}) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`icon ${className}`}
            style={style}
            aria-hidden="true"
        >
            <path d={paths[name] || paths.circle} />
        </svg>
    );
}

export function Logo({ compact = false }: { compact?: boolean }) {
    const walletGradientId = useId();

    return (
        <span className="logo">
            <svg viewBox="0 0 48 48" aria-hidden="true">
                <defs>
                    <linearGradient id={walletGradientId} x2="1" y2="1">
                        <stop stopColor="#00a18b" />
                        <stop offset="1" stopColor="#007c72" />
                    </linearGradient>
                </defs>
                <path
                    d="m10 14 24-9 5 11"
                    fill="#ffd356"
                    stroke="#186657"
                    strokeWidth="1.5"
                />
                <path
                    d="m14 14 20-5 3 7"
                    fill="#ffea92"
                    stroke="#186657"
                    strokeWidth="1.2"
                />
                <rect
                    x="5"
                    y="13"
                    width="36"
                    height="31"
                    rx="7"
                    fill={`url(#${walletGradientId})`}
                    stroke="#00625d"
                    strokeWidth="1.4"
                />
                <path d="M5 20h36" stroke="#5dd5ba" strokeWidth="1.5" />
                <rect
                    x="29"
                    y="25"
                    width="15"
                    height="10"
                    rx="4"
                    fill="#10bba0"
                    stroke="#00625d"
                    strokeWidth="1.4"
                />
                <circle cx="35" cy="30" r="2" fill="#ffe16b" />
            </svg>
            {!compact && (
                <span>
                    Utang<span>PH</span>
                </span>
            )}
        </span>
    );
}
