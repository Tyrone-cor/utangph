import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Debt } from "../../shared/finance";
import {
    debtOutstanding,
    debtStatus,
    formatDate,
    money,
} from "../../shared/finance";
import { Avatar } from "./Avatar";
import { Badge, colors, s } from "./ui";

export function DebtRow({
    debt,
    onPress,
}: {
    debt: Debt;
    onPress: () => void;
}) {
    const status = debtStatus(debt);
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${debt.person}, ${debt.description}, ${money(debt.status === "pending" && debt.shared ? debt.amount : debtOutstanding(debt))}, ${status}`}
            onPress={onPress}
            style={({ pressed }) => [rowStyle.debtRow, pressed && s.dim]}
        >
            <Avatar name={debt.person} src={debt.avatar} />
            <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.bold} numberOfLines={1}>
                    {debt.person}
                </Text>
                <Text style={s.caption} numberOfLines={1}>
                    {debt.description}
                </Text>
                <Text style={[s.caption, { fontSize: 10 }]}>
                    {debt.shared ? "Shared" : "Personal"} ·{" "}
                    {formatDate(debt.dueDate ?? debt.date)}
                </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 7 }}>
                <Text
                    style={[
                        s.bold,
                        {
                            color:
                                debt.direction === "lent"
                                    ? colors.teal
                                    : colors.red,
                        },
                    ]}
                >
                    {debt.direction === "lent" ? "+" : "−"}
                    {money(
                        debt.shared && debt.status === "pending"
                            ? debt.amount
                            : debtOutstanding(debt),
                    )}
                </Text>
                <Badge label={status} />
            </View>
        </Pressable>
    );
}

const rowStyle = StyleSheet.create({
    debtRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 13,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.line,
        minHeight: 88,
    },
});
