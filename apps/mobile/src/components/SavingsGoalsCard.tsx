import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiFetch } from "../lib/api";
import { formatMinorLK, useTheCashTheme } from "../lib/theme";
import type { MobileAccount } from "./BanknoteCard";

type SavingsGoal = {
  id: string;
  name: string;
  targetAmountMinor: number;
  currentAmountMinor: number;
  accountId: string | null;
  targetDate?: string | null;
};

type Props = {
  accounts: readonly MobileAccount[];
  refreshTrigger: number;
};

function getDaysRemainingLabel(
  targetDate: string | null | undefined
): string | null {
  if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = targetDate.split("-").map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  if (diffDays > 1) return `${diffDays} days left`;
  if (diffDays === 1) return "1 day left";
  if (diffDays === 0) return "Due today";
  const overdue = Math.abs(diffDays);
  return overdue === 1 ? "1 day overdue" : `${overdue} days overdue`;
}

export function SavingsGoalsCard({ accounts, refreshTrigger }: Props) {
  const theme = useTheCashTheme();
  const insets = useSafeAreaInsets();
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<SavingsGoal | null>(null);
  const [contributingId, setContributingId] = useState<string | null>(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [contribError, setContribError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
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

  const handleContribute = async () => {
    if (!contributingId) return;
    const goalId = contributingId;
    const amount = Number(contributionAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setContribError("Enter a valid contribution amount.");
      return;
    }

    setBusyId(goalId);
    setContribError(null);
    try {
      await apiFetch(`/api/goals/${goalId}/contribute`, {
        method: "POST",
        body: JSON.stringify({ amountMinor: Math.round(amount * 100) }),
      });
      setContributionAmount("");
      setContributingId(null);
      await loadGoals();
    } catch (err) {
      setContribError(err instanceof Error ? err.message : "Could not add funds.");
    } finally {
      setBusyId(null);
    }
  };

  const openAddModal = () => {
    setEditingGoal(null);
    setName("");
    setTargetAmount("");
    setTargetDate("");
    setAccountId("");
    setFormError(null);
    setGoalModalOpen(true);
  };

  const openEditModal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setName(goal.name);
    setTargetAmount(String(goal.targetAmountMinor / 100));
    setTargetDate(goal.targetDate ?? "");
    setAccountId(goal.accountId ?? "");
    setFormError(null);
    setGoalModalOpen(true);
  };

  const handleSave = async () => {
    const numericTarget = Number(targetAmount);
    if (!name.trim() || !Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFormError("Enter a goal name and valid target amount.");
      return;
    }
    if (
      targetDate.trim() &&
      !/^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())
    ) {
      setFormError("Enter the target date as YYYY-MM-DD.");
      return;
    }

    setCreating(true);
    setFormError(null);
    try {
      const payload = {
        name: name.trim(),
        targetAmountMinor: Math.round(numericTarget * 100),
        accountId: accountId || null,
        targetDate: targetDate.trim() || null,
      };
      await apiFetch(
        editingGoal ? `/api/goals/${editingGoal.id}` : "/api/goals",
        {
          method: editingGoal ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        }
      );
      setGoalModalOpen(false);
      setEditingGoal(null);
      await loadGoals();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not save savings goal."
      );
    } finally {
      setCreating(false);
    }
  };

  const openContributionModal = (goalId: string) => {
    setError(null);
    setContribError(null);
    setContributionAmount("");
    setContributingId(goalId);
  };

  const handleConfirmDelete = async () => {
    if (!deletingGoal) return;
    setBusyId(deletingGoal.id);
    try {
      await apiFetch(`/api/goals/${deletingGoal.id}`, { method: "DELETE" });
      setDeletingGoal(null);
      await loadGoals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete goal.");
      setDeletingGoal(null);
    } finally {
      setBusyId(null);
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
          onPress={openAddModal}
          style={[styles.button, { borderColor: theme.line }]}
        >
          <Text style={[styles.buttonText, { color: theme.ink }]}>+ Add goal</Text>
        </Pressable>
      </View>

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
            const daysLabel = getDaysRemainingLabel(goal.targetDate);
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
                    {daysLabel ? ` · ${daysLabel}` : ""}
                    {linkedAccount ? ` · Linked to ${linkedAccount.name}` : ""}
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openEditModal(goal)}
                      style={[styles.button, { borderColor: theme.line }]}
                    >
                      <Text style={[styles.buttonText, { color: theme.muted }]}>
                        Edit
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setDeletingGoal(goal)}
                      style={[styles.button, { borderColor: theme.line }]}
                    >
                      <Text style={[styles.buttonText, { color: theme.over }]}>
                        Delete
                      </Text>
                    </Pressable>
                    {!linkedAccount && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openContributionModal(goal.id)}
                        style={[styles.button, { borderColor: theme.ink }]}
                      >
                        <Text style={[styles.buttonText, { color: theme.ink }]}>
                          + Funds
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {error && <Text style={[styles.error, { color: theme.over }]}>{error}</Text>}

      <Modal
        visible={goalModalOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setGoalModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalBackdrop}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                paddingBottom: Math.max(28, insets.bottom + 16),
                maxHeight: "90%",
              },
            ]}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.sheetTop}>
                <Text style={[styles.title, { color: theme.ink }]}>
                  {editingGoal ? "Edit savings goal" : "New savings goal"}
                </Text>
                <Pressable
                  onPress={() => setGoalModalOpen(false)}
                  style={[styles.button, { borderColor: theme.line }]}
                >
                  <Text style={[styles.buttonText, { color: theme.muted }]}>
                    Close
                  </Text>
                </Pressable>
              </View>

              <TextInput
                accessibilityLabel="Goal name"
                placeholder="Goal name"
                placeholderTextColor={theme.muted}
                value={name}
                onChangeText={setName}
                style={[
                  styles.modalInput,
                  { borderColor: theme.line, color: theme.ink, marginTop: 14 },
                ]}
              />
              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  accessibilityLabel="Goal target amount"
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  value={targetAmount}
                  onChangeText={setTargetAmount}
                  style={[styles.amountInput, { color: theme.ink }]}
                />
              </View>
              <TextInput
                accessibilityLabel="Goal target date"
                placeholder="Target date (YYYY-MM-DD, optional)"
                placeholderTextColor={theme.muted}
                value={targetDate}
                onChangeText={setTargetDate}
                style={[
                  styles.modalInput,
                  { borderColor: theme.line, color: theme.ink },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Savings account (optional)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chipRow}>
                  {[
                    { id: "", name: "Manual tracking" },
                    ...savingsAccounts,
                  ].map((account) => {
                    const selected = accountId === account.id;
                    return (
                      <Pressable
                        key={account.id || "manual"}
                        onPress={() => setAccountId(account.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: selected ? theme.ink : theme.line,
                            backgroundColor: selected ? theme.ink : "transparent",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: selected ? theme.paper : theme.ink },
                          ]}
                        >
                          {account.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {formError && (
                <Text style={[styles.error, { color: theme.over, marginTop: 8 }]}>
                  {formError}
                </Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setGoalModalOpen(false)}
                  style={[
                    styles.primaryBtn,
                    { borderWidth: 1, borderColor: theme.line, flex: 1 },
                  ]}
                >
                  <Text style={{ color: theme.muted, fontWeight: "600" }}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={creating}
                  onPress={handleSave}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                    creating && styles.disabled,
                  ]}
                >
                  <Text style={{ color: theme.paper, fontWeight: "600" }}>
                    {creating
                      ? "Saving..."
                      : editingGoal
                        ? "Save changes"
                        : "Save goal"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={contributingId !== null}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setContributingId(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalBackdrop}
        >
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.surface,
                paddingBottom: Math.max(28, insets.bottom + 16),
              },
            ]}
          >
            <View style={styles.sheetTop}>
              <Text style={[styles.title, { color: theme.ink }]}>
                Add funds
                {contributingId
                  ? ` · ${goals.find((goal) => goal.id === contributingId)?.name ?? ""}`
                  : ""}
              </Text>
              <Pressable
                onPress={() => setContributingId(null)}
                style={[styles.button, { borderColor: theme.line }]}
              >
                <Text style={[styles.buttonText, { color: theme.muted }]}>
                  Close
                </Text>
              </Pressable>
            </View>
            <View style={styles.amountRow}>
              <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
              <TextInput
                accessibilityLabel="Contribution amount"
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={theme.muted}
                value={contributionAmount}
                onChangeText={setContributionAmount}
                style={[styles.amountInput, { color: theme.ink }]}
              />
            </View>
            {contribError && (
              <Text style={[styles.error, { color: theme.over, marginTop: 8 }]}>
                {contribError}
              </Text>
            )}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setContributingId(null)}
                style={[
                  styles.primaryBtn,
                  { borderWidth: 1, borderColor: theme.line, flex: 1 },
                ]}
              >
                <Text style={{ color: theme.muted, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busyId === contributingId}
                onPress={() => {
                  void handleContribute();
                }}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.ink, flex: 2 },
                  busyId === contributingId && styles.disabled,
                ]}
              >
                <Text style={{ color: theme.paper, fontWeight: "600" }}>
                  {busyId === contributingId ? "Adding..." : "Add funds"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={deletingGoal !== null}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setDeletingGoal(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View
            style={[
              styles.confirmCard,
              { backgroundColor: theme.surface, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.title, { color: theme.ink }]}>
              Delete savings goal?
            </Text>
            <Text style={[styles.confirmText, { color: theme.muted }]}>
              “{deletingGoal?.name}” will be removed from your savings goals.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeletingGoal(null)}
                style={[
                  styles.primaryBtn,
                  { borderWidth: 1, borderColor: theme.line, flex: 1 },
                ]}
              >
                <Text style={{ color: theme.muted, fontWeight: "600" }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                disabled={busyId === deletingGoal?.id}
                onPress={handleConfirmDelete}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.over, flex: 1 },
                  busyId === deletingGoal?.id && styles.disabled,
                ]}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>
                  {busyId === deletingGoal?.id ? "Deleting..." : "Delete"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  fieldLabel: {
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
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
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: 8,
  },
  progressText: {
    flex: 1,
    fontSize: 11,
  },
  actions: {
    flexDirection: "row",
    gap: 6,
    justifyContent: "flex-end",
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 20,
  },
  sheetTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginVertical: 14,
  },
  amountInput: {
    flex: 1,
    fontSize: 40,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  confirmCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 20,
  },
  confirmText: {
    fontSize: 14,
    marginTop: 6,
  },
  primaryBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
