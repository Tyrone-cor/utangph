import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { Debt } from "../../shared/finance";
import {
    debtOutstanding,
    debtStatus,
    formatDate,
    money,
} from "../../shared/finance";
import { Avatar } from "./Avatar";
import { Badge, Touch as Pressable, colors, s } from "./ui";

export function DebtRow({
    debt,
    onPress,
}: {
    debt: Debt;
    onPress: () => void;
}) {
    const status = debtStatus(debt);
    const { width, fontScale } = useWindowDimensions();
    const stacked = width < 360 || fontScale > 1.3;
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${debt.person}, ${debt.description}, ${money(debt.status === "pending" && debt.shared ? debt.amount : debtOutstanding(debt))}, ${status}`}
            onPress={onPress}
            style={({ pressed }) => [rowStyle.debtRow, pressed && s.dim]}
        >
            {!stacked && <Avatar name={debt.person} src={debt.avatar} />}
            <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.bold} numberOfLines={1}>
                    {debt.person}
                </Text>
                <Text style={s.caption} numberOfLines={1}>
                    {debt.description}
                </Text>
                <Text style={s.caption}>
                    {debt.shared ? "Shared" : "Personal"} ·{" "}
                    {formatDate(debt.dueDate ?? debt.date)}
                </Text>
            </View>
            <View
                style={{
                    alignItems: "flex-end",
                    gap: 7,
                    flexShrink: 1,
                    maxWidth: "50%",
                }}
            >
                <Text
                    style={[
                        s.bold,
                        s.amount,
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
        paddingVertical: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.line,
        minHeight: 88,
    },
});
