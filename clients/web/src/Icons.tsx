import { useId, type CSSProperties } from "react";

const paths: Record<string, string> = {
    house: "m3 10 9-7 9 7v11h-6v-7H9v7H3Z",
    arrowUpRight: "M6 18 18 6M6 6h12v12",
    arrowLeft: "M20 12H4m6-6-6 6 6 6",
    archive: "M3 3h18v5H3Zm2 5v13h14V8m-10 4h6",
    upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
    empty: "m3 7 9-4 9 4v14H3Zm0 0 9 4 9-4m-9 4v10",
    paperclip: "m9 17 8-8a3 3 0 0 0-4-4L4 14a5 5 0 0 0 7 7L21 11",
    target: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-4 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-4 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
    globe: "M3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18Zm9 9a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    home: "m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
    coins: "M20 6c0 2-3.6 3-8 3S4 8 4 6s3.6-3 8-3 8 1 8 3Zm0 0v5c0 2-3.6 3-8 3s-8-1-8-3V6m16 5v5c0 2-3.6 3-8 3s-8-1-8-3v-5m16 5v3c0 2-3.6 3-8 3s-8-1-8-3v-3",
    groups: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 20a3 3 0 0 0 6 0",
    chart: "M3 3v18h18M6 15l5-5 4 3 6-8m-5 0h5v5",
    search: "M21 21l-5.2-5.2M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
    plus: "M12 5v14M5 12h14",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    down: "M12 4v16m-7-7 7 7 7-7",
    up: "M12 20V4m-7 7 7-7 7 7",
    chevron: "m9 5 7 7-7 7",
    chevronDown: "m6 9 6 6 6-6",
    more: "M12 5h.01M12 12h.01M12 19h.01",
    calendar:
        "M8 2v4m8-4v4M3 10h18M4 4h16a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z",
    split: "M12 3v5m0 0c-6 0-7 3-7 7v6m7-13c6 0 7 3 7 7v6M2 18l3 3 3-3m8 0 3 3 3-3",
    qr: "M3 3h6v6H3Zm12 0h6v6h-6ZM3 15h6v6H3Zm12 0h2v2h4v4h-6Zm-3-3h3m-3 3v6m9-9v2M3 12h6m3-9v6m6 3h3",
    wallet: "M20 7V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v12H5a3 3 0 0 1-3-3V6m18 7h-5v5h5Z",
    check: "m5 12 4 4L19 6",
    close: "m6 6 12 12M6 18 18 6",
    clock: "M12 8v5l3 2m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
    shield: "M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Zm-5 10 3 3 7-7",
    settings:
        "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-3-5h6l1 3 3 1 2 5-2 4-3 1-1 4H9l-1-4-3-1-2-4 2-5 3-1Z",
    logout: "M9 3H4v18h5m6-14 5 5-5 5M8 12h12",
    crown: "m3 7 5 4 4-7 4 7 5-4-2 13H5Z",
    leaf: "M20 3C7 1 0 12 7 18s16-3 13-15ZM4 21 16 9",
    mail: "M3 5h18v14H3Zm0 1 9 7 9-7",
    edit: "m15 5 4 4M4 20l4-1L21 6l-4-4L4 15Zm-1 1h18",
    user: "M20 21v-2a7 7 0 0 0-14 0v2m12-14a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
    info: "M12 11v6m0-10h.01m9 5a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    filter: "M4 7h16M7 12h10m-7 5h4",
    sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2m-2 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
    heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
    menu: "M3 6h18M3 12h18M3 18h18",
    copy: "M8 8h13v13H8ZM16 8V3H3v13h5",
    receipt: "M5 3h14v19l-3-2-4 2-4-2-3 2ZM8 7h8M8 11h8m-8 4h4",
    sparkles:
        "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4",
    trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
    beach: "M3 21h18M12 20V4M3 12a9 9 0 0 1 18 0ZM7 12a5 9 0 0 1 10 0",
    book: "M3 3h6a3 3 0 0 1 3 3v15a3 3 0 0 0-3-3H3Zm18 0h-6a3 3 0 0 0-3 3v15a3 3 0 0 1 3-3h6Z",
    bank: "m2 8 10-6 10 6ZM3 21h18M6 11v7m6-7v7m6-7v7",
    link: "m10 13 4-4m-6 6-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 3 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0",
    help: "M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01m9-5a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    flag: "M4 22V3m0 0c5-4 10 4 16 0v12c-6 4-11-4-16 0",
    refresh: "M20 7V2l-3 3a9 9 0 1 0 3 12M20 2h-5",
    coffee: "M3 7h14v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5Zm14 1h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2",
    lock: "M5 10h14v11H5Zm3 0V6a4 4 0 0 1 8 0v4",
    send: "m22 2-7 20-4-9L2 9Zm0 0L11 13",
    file: "M14 2H4v20h16V8Zm0 0v6h6M8 12h8m-8 4h6",
    phone: "M6 2h12v20H6Zm5 17h2",
    minus: "M5 12h14",
    circle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    image: "M3 3h18v18H3Zm0 14 6-6 5 5 3-3 4 4M8 7h.01",
};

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
