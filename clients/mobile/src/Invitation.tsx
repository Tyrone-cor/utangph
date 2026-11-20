import { useEffect, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import { useAuth } from "@untangph/auth/react";
import { errorMessage as describeError } from "./errors";
import type { Account } from "../../shared/sharing";
import { formatDate, money } from "../../shared/finance";
import type { Workspace } from "./useWorkspace";
import { Avatar } from "./Avatar";
import { Button, Card, Check, Notice, colors, s } from "./ui";

interface Invitation {
    sender: Account;
    description: string;
    amount: number;
    direction: string;
    date: string;
    due_date: string | null;
    expires_at: string;
    debt_id: string | null;
}
export function Invitation({
    token,
    workspace,
    onAccepted,
}: {
    token: string;
    workspace: Workspace;
    onAccepted: (id: string) => void;
}) {
    const { session } = useAuth();
    const [record, setRecord] = useState<Invitation | null>(null);
    const [error, setError] = useState("");
    const [agree, setAgree] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setError("");
        setRecord(null);
        void session.api
            .request<{ data: Invitation }>(`/debt-invitations/${token}`, {
                signal: controller.signal,
            })
            .then(({ body }) => {
                if (!controller.signal.aborted) {
                    if (!body?.data)
                        throw new Error("This invitation is unavailable.");
                    setRecord(body.data);
                }
            })
            .catch((failure) => {
                if (!controller.signal.aborted)
                    setError(describeError(failure));
            });
        return () => controller.abort();
    }, [session, token, attempt]);
    return (
        <>
            <Notice error>{error || workspace.error}</Notice>
            {!record && !error && <ActivityIndicator color={colors.teal} />}
            {error && (
                <Button
                    title="Try again"
                    secondary
                    onPress={() => setAttempt(attempt + 1)}
                />
            )}
            {record && (
                <>
                    <Avatar
                        name={record.sender.display_name}
                        src={record.sender.avatar}
                        accountId={record.sender.id}
                        large
                    />
                    <Text style={s.h2}>{record.sender.display_name}</Text>
                    <Card>
                        <Text style={s.h2}>{record.description}</Text>
                        <Text style={s.h1}>{money(record.amount)}</Text>
                        <Text style={s.body}>
                            {record.direction === "borrowed"
                                ? "You would owe"
                                : "You would be owed"}{" "}
                            this amount.
                        </Text>
                        <Text style={s.caption}>
                            Transaction {formatDate(record.date)}
                        </Text>
                        <Text style={s.caption}>
                            Due {formatDate(record.due_date ?? undefined)}
                        </Text>
                        <Text style={s.caption}>
                            Invitation expires {formatDate(record.expires_at)}
                        </Text>
                    </Card>
                    <Check
                        label="I recognize this account and agree to these debt terms."
                        checked={agree}
                        onChange={setAgree}
                    />
                    <Button
                        title={
                            record.debt_id
                                ? "Open accepted debt"
                                : "Accept and link debt"
                        }
                        disabled={!agree}
                        busy={workspace.busy}
                        onPress={() => {
                            void workspace
                                .mutate(
                                    `/debt-invitations/${token}/claim`,
                                    {},
                                    "Debt linked to your account",
                                )
                                .then((debt) => {
                                    if (debt) onAccepted(`linked-${debt.id}`);
                                });
                        }}
                    />
                </>
            )}
        </>
    );
}
