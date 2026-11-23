import { useId } from "react";
import Svg, {
    Circle,
    Defs,
    LinearGradient,
    Path,
    Rect,
    Stop,
} from "react-native-svg";
import { paths } from "../../shared/icons";
import { colors } from "./theme";

const nativePaths: Record<string, string> = {
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
    eyeOff: "m3 3 18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a20 20 0 0 1-3 3.7M6.3 6.3A23 23 0 0 0 2 12s4 7 10 7a11 11 0 0 0 5.7-1.7M10 10a3 3 0 0 0 4 4",
};

export function Icon({
    name,
    size = 20,
    color = colors.teal,
}: {
    name: string;
    size?: number;
    color?: string;
}) {
    return (
        <Svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke={color}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
        >
            <Path d={nativePaths[name] || paths[name] || paths.circle} />
        </Svg>
    );
}

export function WalletLogo({ size = 38 }: { size?: number }) {
    const walletGradientId = useId();

    return (
        <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false}>
            <Defs>
                <LinearGradient id={walletGradientId} x2="100%" y2="100%">
                    <Stop stopColor="#00a18b" />
                    <Stop offset="1" stopColor="#007c72" />
                </LinearGradient>
            </Defs>
            <Path
                d="m10 14 24-9 5 11"
                fill="#ffd356"
                stroke="#186657"
                strokeWidth={1.5}
            />
            <Path
                d="m14 14 20-5 3 7"
                fill="#ffea92"
                stroke="#186657"
                strokeWidth={1.2}
            />
            <Rect
                x={5}
                y={13}
                width={36}
                height={31}
                rx={7}
                fill={`url(#${walletGradientId})`}
                stroke="#00625d"
                strokeWidth={1.4}
            />
            <Path d="M5 20h36" stroke="#5dd5ba" strokeWidth={1.5} />
            <Rect
                x={29}
                y={25}
                width={15}
                height={10}
                rx={4}
                fill="#10bba0"
                stroke="#00625d"
                strokeWidth={1.4}
            />
            <Circle cx={35} cy={30} r={2} fill="#ffe16b" />
        </Svg>
    );
}
