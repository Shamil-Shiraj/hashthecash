import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { apiFetch } from "../lib/api";
import { formatMinorLK, useTheCashTheme } from "../lib/theme";

type RecurringRule = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  payee: string | null;
  note: string | null;
  frequency: "weekly" | "monthly" | "yearly";
  nextRunDate: string;
};

type Props = {
  todayStr: string;
  refreshTrigger: number;
  onTransactionsChanged: () => Promise<void>;
};

export function RecurringBillsCard({
  todayStr,
  refreshTrigger,
  onTransactionsChanged,
}: Props) {
  const theme = useTheCashTheme();
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ items: RecurringRule[] }>("/api/recurring");
      setRules(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recurring bills.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules, refreshTrigger]);

  const handleLogNow = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await apiFetch(`/api/recurring/${id}/run`, { method: "POST" });
      await Promise.all([loadRules(), onTransactionsChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log recurring transaction.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={[styles.section, { borderTopColor: theme.line }]}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <Text style={[styles.title, { color: theme.ink }]}>Recurring Bills</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            Fixed weekly, monthly, or yearly transactions.
          </Text>
        </View>
      </View>

      {loading ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          Loading recurring bills...
        </Text>
      ) : rules.length === 0 ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          No recurring bills yet.
        </Text>
      ) : (
        <View style={styles.list}>
          {rules.map((rule) => {
            const isDue = rule.nextRunDate <= todayStr;
            const amountColor =
              rule.type === "income"
                ? theme.income
                : rule.type === "transfer"
                  ? theme.transfer
                  : theme.ink;
            const amountPrefix =
              rule.type === "income" ? "+" : rule.type === "expense" ? "−" : "";

            return (
              <View
                key={rule.id}
                style={[styles.rule, { borderBottomColor: theme.line }]}
              >
                <View style={styles.ruleDetails}>
                  <View style={styles.ruleTitleRow}>
                    <Text
                      numberOfLines={1}
                      style={[styles.ruleTitle, { color: theme.ink }]}
                    >
                      {rule.payee || rule.note || "Recurring item"}
                    </Text>
                    {isDue && (
                      <View style={[styles.duePill, { backgroundColor: theme.line }]}>
                        <Text style={[styles.dueText, { color: theme.ink }]}>Due</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.subtitle, { color: theme.muted }]}>
                    {rule.frequency} · Due {rule.nextRunDate}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <Text style={[styles.amount, { color: amountColor }]}>
                    {amountPrefix}
                    {formatMinorLK(rule.amountMinor)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === rule.id}
                    onPress={() => handleLogNow(rule.id)}
                    style={[
                      styles.button,
                      { borderColor: theme.line },
                      busyId === rule.id && styles.disabled,
                    ]}
                  >
                    <Text style={[styles.buttonText, { color: theme.ink }]}>
                      {busyId === rule.id ? "Logging..." : "Log now"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {error && <Text style={[styles.error, { color: theme.over }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headingCopy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 12,
  },
  message: {
    fontSize: 13,
  },
  list: {
    gap: 10,
  },
  rule: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  ruleDetails: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  ruleTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ruleTitle: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  duePill: {
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dueText: {
    fontSize: 10,
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  amount: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  button: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  buttonText: {
    fontSize: 11,
    fontWeight: "500",
  },
  disabled: {
    opacity: 0.5,
  },
  error: {
    fontSize: 12,
  },
});
