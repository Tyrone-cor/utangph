import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import type { Profile } from "./finance";

type AvatarProfile = Pick<Profile, "name" | "displayName" | "avatar">;
const ProfileContext = createContext<{
    userId?: string;
    profile: AvatarProfile;
} | null>(null);

export function AvatarProvider({
    userId,
    profile,
    children,
}: {
    userId?: string;
    profile: AvatarProfile;
    children: ReactNode;
}) {
    return (
        <ProfileContext.Provider value={{ userId, profile }}>
            {children}
        </ProfileContext.Provider>
    );
}

export function Avatar({
    name,
    src,
    small = false,
    profile,
    accountId,
    className = "",
}: {
    name: string;
    src?: string | null;
    small?: boolean;
    profile?: AvatarProfile;
    accountId?: string;
    className?: string;
}) {
    const context = useContext(ProfileContext);
    const owner = profile ?? context?.profile;
    const self =
        owner &&
        (accountId
            ? accountId === context?.userId
            : name.trim().toLocaleLowerCase() === "you");
    const displayName = self ? owner.displayName || owner.name : name;
    const source = self ? owner.avatar : src;
    const [failedSource, setFailedSource] = useState<string | null>(null);
    return (
        <span
            className={`avatar ${small ? "small" : ""} ${className}`.trim()}
            aria-hidden="true"
        >
            {source && source !== failedSource ? (
                <img
                    key={source}
                    src={source}
                    alt=""
                    onError={() => setFailedSource(source)}
                />
            ) : (
                displayName
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")
                    .toLocaleUpperCase()
            )}
        </span>
    );
}
