import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { apiFetch } from "../lib/api";
import { formatMinorLK, useTheCashTheme } from "../lib/theme";
import type { MobileAccount } from "./BanknoteCard";

type RecurringRule = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  payee: string | null;
  note: string | null;
  frequency: "weekly" | "monthly" | "yearly";
  nextRunDate: string;
};

type RecurringCategory = {
  id: string;
  name: string;
  type: "income" | "expense";
};

type Props = {
  accounts: readonly MobileAccount[];
  categories: readonly RecurringCategory[];
  todayStr: string;
  refreshTrigger: number;
  onTransactionsChanged: () => Promise<void>;
};

export function RecurringBillsCard({
  accounts,
  categories,
  todayStr,
  refreshTrigger,
  onTransactionsChanged,
}: Props) {
  const theme = useTheCashTheme();
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<"income" | "expense" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [categoryId, setCategoryId] = useState(
    categories.find((category) => category.type === "expense")?.id ?? ""
  );
  const [frequency, setFrequency] = useState<"weekly" | "monthly" | "yearly">(
    "monthly"
  );
  const [nextRunDate, setNextRunDate] = useState(todayStr);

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

  const handleCreate = async () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter a valid amount.");
      return;
    }
    if (!accounts.some((account) => account.id === accountId)) {
      setError("Choose an account.");
      return;
    }
    if (type === "transfer" && (!toAccountId || toAccountId === accountId)) {
      setError("Choose a different destination account.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRunDate)) {
      setError("Enter the next run date as YYYY-MM-DD.");
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await apiFetch("/api/recurring", {
        method: "POST",
        body: JSON.stringify({
          type,
          amountMinor: Math.round(numericAmount * 100),
          accountId,
          toAccountId: type === "transfer" ? toAccountId : null,
          categoryId: type === "transfer" ? null : categoryId || null,
          payee: payee.trim() || null,
          note: null,
          frequency,
          nextRunDate,
        }),
      });
      setAmount("");
      setPayee("");
      setShowForm(false);
      await loadRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save recurring rule.");
    } finally {
      setCreating(false);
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
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setError(null);
            setShowForm((visible) => !visible);
          }}
          style={[styles.button, { borderColor: theme.line }]}
        >
          <Text style={[styles.buttonText, { color: theme.ink }]}>
            {showForm ? "Cancel" : "+ Add rule"}
          </Text>
        </Pressable>
      </View>

      {showForm && (
        <View style={[styles.form, { borderColor: theme.line }]}>
          <View style={styles.choiceRow}>
            {(["expense", "income", "transfer"] as const).map((option) => (
              <Pressable
                key={option}
                onPress={() => {
                  setType(option);
                  if (option !== "transfer") {
                    setCategoryId(
                      categories.find((category) => category.type === option)?.id ??
                        ""
                    );
                  }
                }}
                style={[
                  styles.choice,
                  { borderColor: type === option ? theme.ink : theme.line },
                ]}
              >
                <Text style={[styles.choiceText, { color: theme.ink }]}>
                  {option[0]?.toUpperCase()}
                  {option.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Recurring amount"
            keyboardType="decimal-pad"
            placeholder="Amount (LKR)"
            placeholderTextColor={theme.muted}
            value={amount}
            onChangeText={setAmount}
            style={[styles.input, { borderColor: theme.line, color: theme.ink }]}
          />
          <TextInput
            accessibilityLabel="Payee or title"
            placeholder="Payee / title"
            placeholderTextColor={theme.muted}
            value={payee}
            onChangeText={setPayee}
            style={[styles.input, { borderColor: theme.line, color: theme.ink }]}
          />
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>Frequency</Text>
          <View style={styles.choiceRow}>
            {(["weekly", "monthly", "yearly"] as const).map((option) => (
              <Pressable
                key={option}
                onPress={() => setFrequency(option)}
                style={[
                  styles.choice,
                  { borderColor: frequency === option ? theme.ink : theme.line },
                ]}
              >
                <Text style={[styles.choiceText, { color: theme.ink }]}>
                  {option[0]?.toUpperCase()}
                  {option.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>Account</Text>
          <View style={styles.choiceRow}>
            {accounts.map((account) => (
              <Pressable
                key={account.id}
                onPress={() => setAccountId(account.id)}
                style={[
                  styles.choice,
                  { borderColor: accountId === account.id ? theme.ink : theme.line },
                ]}
              >
                <Text style={[styles.choiceText, { color: theme.ink }]}>
                  {account.name}
                </Text>
              </Pressable>
            ))}
          </View>
          {type === "transfer" ? (
            <>
              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Destination account
              </Text>
              <View style={styles.choiceRow}>
                {accounts.map((account) => (
                  <Pressable
                    key={account.id}
                    onPress={() => setToAccountId(account.id)}
                    style={[
                      styles.choice,
                      {
                        borderColor:
                          toAccountId === account.id ? theme.ink : theme.line,
                      },
                    ]}
                  >
                    <Text style={[styles.choiceText, { color: theme.ink }]}>
                      {account.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Category (optional)
              </Text>
              <View style={styles.choiceRow}>
                <Pressable
                  onPress={() => setCategoryId("")}
                  style={[
                    styles.choice,
                    { borderColor: !categoryId ? theme.ink : theme.line },
                  ]}
                >
                  <Text style={[styles.choiceText, { color: theme.ink }]}>
                    No category
                  </Text>
                </Pressable>
                {categories
                  .filter((category) => category.type === type)
                  .map((category) => (
                    <Pressable
                      key={category.id}
                      onPress={() => setCategoryId(category.id)}
                      style={[
                        styles.choice,
                        {
                          borderColor:
                            categoryId === category.id ? theme.ink : theme.line,
                        },
                      ]}
                    >
                      <Text style={[styles.choiceText, { color: theme.ink }]}>
                        {category.name}
                      </Text>
                    </Pressable>
                  ))}
              </View>
            </>
          )}
          <TextInput
            accessibilityLabel="Next run date"
            placeholder="Next run date (YYYY-MM-DD)"
            placeholderTextColor={theme.muted}
            value={nextRunDate}
            onChangeText={setNextRunDate}
            style={[styles.input, { borderColor: theme.line, color: theme.ink }]}
          />
          <Pressable
            accessibilityRole="button"
            disabled={creating}
            onPress={handleCreate}
            style={[
              styles.submitButton,
              { backgroundColor: theme.ink },
              creating && styles.disabled,
            ]}
          >
            <Text style={[styles.submitText, { color: theme.paper }]}>
              {creating ? "Saving..." : "Save rule"}
            </Text>
          </Pressable>
        </View>
      )}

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
  form: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  choiceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  choiceText: {
    fontSize: 11,
  },
  fieldLabel: {
    fontSize: 12,
    marginBottom: -5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  submitButton: {
    alignItems: "center",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  submitText: {
    fontSize: 12,
    fontWeight: "600",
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
