import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { apiFetch } from "../lib/api";
import { formatMinorLK, useTheCashTheme } from "../lib/theme";
import type { MobileAccount } from "./BanknoteCard";

type SavingsGoal = {
  id: string;
  name: string;
  targetAmountMinor: number;
  currentAmountMinor: number;
  accountId: string | null;
};

type Props = {
  accounts: readonly MobileAccount[];
  refreshTrigger: number;
};

export function SavingsGoalsCard({ accounts, refreshTrigger }: Props) {
  const theme = useTheCashTheme();
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [contributingId, setContributingId] = useState<string | null>(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const savingsAccounts = accounts.filter((account) => account.type === "savings");

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ items: SavingsGoal[] }>("/api/goals");
      setGoals(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load savings goals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals();
  }, [loadGoals, refreshTrigger]);

  const handleContribute = async (goalId: string) => {
    const amount = Number(contributionAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid contribution amount.");
      return;
    }

    setBusyId(goalId);
    setError(null);
    try {
      await apiFetch(`/api/goals/${goalId}/contribute`, {
        method: "POST",
        body: JSON.stringify({ amountMinor: Math.round(amount * 100) }),
      });
      setContributionAmount("");
      setContributingId(null);
      await loadGoals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add funds.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async () => {
    const numericTarget = Number(targetAmount);
    if (!name.trim() || !Number.isFinite(numericTarget) || numericTarget <= 0) {
      setError("Enter a goal name and valid target amount.");
      return;
    }
    if (
      targetDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)
    ) {
      setError("Enter the target date as YYYY-MM-DD.");
      return;
    }

    setCreating(true);
    setError(null);
    try {
      await apiFetch("/api/goals", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          targetAmountMinor: Math.round(numericTarget * 100),
          accountId: accountId || null,
          targetDate: targetDate || null,
        }),
      });
      setName("");
      setTargetAmount("");
      setTargetDate("");
      setAccountId("");
      setShowForm(false);
      await loadGoals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create savings goal.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <View style={[styles.section, { borderTopColor: theme.line }]}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <Text style={[styles.title, { color: theme.ink }]}>Savings Goals</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            Track progress toward your savings targets.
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
            {showForm ? "Cancel" : "+ Add goal"}
          </Text>
        </Pressable>
      </View>

      {showForm && (
        <View style={[styles.form, { borderColor: theme.line }]}>
          <TextInput
            accessibilityLabel="Goal name"
            placeholder="Goal name"
            placeholderTextColor={theme.muted}
            value={name}
            onChangeText={setName}
            style={[styles.formInput, { borderColor: theme.line, color: theme.ink }]}
          />
          <TextInput
            accessibilityLabel="Goal target amount"
            keyboardType="decimal-pad"
            placeholder="Target amount (LKR)"
            placeholderTextColor={theme.muted}
            value={targetAmount}
            onChangeText={setTargetAmount}
            style={[styles.formInput, { borderColor: theme.line, color: theme.ink }]}
          />
          <TextInput
            accessibilityLabel="Goal target date"
            placeholder="Target date (YYYY-MM-DD, optional)"
            placeholderTextColor={theme.muted}
            value={targetDate}
            onChangeText={setTargetDate}
            style={[styles.formInput, { borderColor: theme.line, color: theme.ink }]}
          />
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>
            Savings account (optional)
          </Text>
          <View style={styles.choiceRow}>
            <Pressable
              onPress={() => setAccountId("")}
              style={[
                styles.choice,
                { borderColor: !accountId ? theme.ink : theme.line },
              ]}
            >
              <Text style={[styles.choiceText, { color: theme.ink }]}>
                Manual tracking
              </Text>
            </Pressable>
            {savingsAccounts.map((account) => (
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
              {creating ? "Saving..." : "Save goal"}
            </Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          Loading savings goals...
        </Text>
      ) : goals.length === 0 ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          No savings goals yet.
        </Text>
      ) : (
        <View style={styles.list}>
          {goals.map((goal) => {
            const linkedAccount = goal.accountId
              ? accounts.find((account) => account.id === goal.accountId) ?? null
              : null;
            const currentAmountMinor = linkedAccount
              ? linkedAccount.balanceMinor
              : goal.currentAmountMinor;
            const percent =
              goal.targetAmountMinor > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      (currentAmountMinor / goal.targetAmountMinor) * 100
                    )
                  )
                : 0;
            const isContributing = contributingId === goal.id;

            return (
              <View
                key={goal.id}
                style={[styles.goal, { borderBottomColor: theme.line }]}
              >
                <View style={styles.goalHeading}>
                  <Text
                    numberOfLines={1}
                    style={[styles.goalName, { color: theme.ink }]}
                  >
                    {goal.name}
                  </Text>
                  <Text style={[styles.amount, { color: theme.muted }]}>
                    Rs {formatMinorLK(currentAmountMinor)} /{" "}
                    {formatMinorLK(goal.targetAmountMinor)}
                  </Text>
                </View>

                <View style={[styles.track, { backgroundColor: theme.line }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${percent}%`, backgroundColor: theme.ink },
                    ]}
                  />
                </View>

                <View style={styles.footer}>
                  <Text style={[styles.progressText, { color: theme.muted }]}>
                    {currentAmountMinor >= goal.targetAmountMinor
                      ? "Target reached"
                      : `${percent.toFixed(0)}% saved`}
                    {linkedAccount ? ` · Linked to ${linkedAccount.name}` : ""}
                  </Text>
                  {!linkedAccount && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setError(null);
                        setContributingId((previous) =>
                          previous === goal.id ? null : goal.id
                        );
                      }}
                      style={[styles.button, { borderColor: theme.line }]}
                    >
                      <Text style={[styles.buttonText, { color: theme.ink }]}>
                        {isContributing ? "Cancel" : "+ Add funds"}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {isContributing && !linkedAccount && (
                  <View style={styles.contributeForm}>
                    <TextInput
                      accessibilityLabel="Contribution amount"
                      keyboardType="decimal-pad"
                      placeholder="Amount (LKR)"
                      placeholderTextColor={theme.muted}
                      value={contributionAmount}
                      onChangeText={setContributionAmount}
                      style={[
                        styles.input,
                        {
                          borderColor: theme.line,
                          color: theme.ink,
                        },
                      ]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === goal.id}
                      onPress={() => handleContribute(goal.id)}
                      style={[
                        styles.submitButton,
                        { backgroundColor: theme.ink },
                        busyId === goal.id && styles.disabled,
                      ]}
                    >
                      <Text style={[styles.submitText, { color: theme.paper }]}>
                        {busyId === goal.id ? "Adding..." : "Add"}
                      </Text>
                    </Pressable>
                  </View>
                )}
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
  fieldLabel: {
    fontSize: 12,
    marginBottom: -5,
  },
  formInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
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
    gap: 12,
  },
  goal: {
    gap: 9,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  goalHeading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  goalName: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  amount: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 4,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  progressText: {
    flex: 1,
    fontSize: 11,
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
  contributeForm: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  submitButton: {
    borderRadius: 18,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 9,
  },
  submitText: {
    fontSize: 12,
    fontWeight: "500",
  },
  disabled: {
    opacity: 0.5,
  },
  error: {
    fontSize: 12,
  },
});
