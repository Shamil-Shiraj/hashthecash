import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { apiFetch } from "../lib/api";
import { formatMinorLK, useTheCashTheme } from "../lib/theme";
import { syncRecurringReminders } from "../lib/recurringReminders";
import type { MobileAccount } from "./BanknoteCard";

type RecurringFrequency =
  | "weekly"
  | "every_30_days"
  | "every_31_days"
  | "monthly"
  | "yearly";

const FREQUENCY_OPTIONS: readonly {
  key: RecurringFrequency;
  label: string;
}[] = [
  { key: "weekly", label: "Weekly" },
  { key: "every_30_days", label: "30 days" },
  { key: "every_31_days", label: "31 days" },
  { key: "monthly", label: "Monthly" },
  { key: "yearly", label: "Yearly" },
];

const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: "Weekly",
  every_30_days: "Every 30 days",
  every_31_days: "Every 31 days",
  monthly: "Monthly",
  yearly: "Yearly",
};

type RecurringRule = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string | null;
  note: string | null;
  frequency: RecurringFrequency;
  nextRunDate: string;
  isActive: boolean;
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
  const insets = useSafeAreaInsets();
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingRule, setDeletingRule] = useState<RecurringRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [type, setType] = useState<"income" | "expense" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? "");
  const [categoryId, setCategoryId] = useState(
    categories.find((category) => category.type === "expense")?.id ?? ""
  );
  const [frequency, setFrequency] =
    useState<RecurringRule["frequency"]>("monthly");
  const [nextRunDate, setNextRunDate] = useState(todayStr);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ items: RecurringRule[] }>("/api/recurring");
      const items = data.items ?? [];
      setRules(items);
      syncRecurringReminders(items).catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Could not sync recurring reminders."
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recurring bills.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules, refreshTrigger]);

  const openAddModal = () => {
    setEditingId(null);
    setType("expense");
    setAmount("");
    setPayee("");
    setFrequency("monthly");
    setNextRunDate(todayStr);
    setAccountId(accounts[0]?.id ?? "");
    setToAccountId(accounts[1]?.id ?? "");
    setCategoryId(
      categories.find((category) => category.type === "expense")?.id ?? ""
    );
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (rule: RecurringRule) => {
    setEditingId(rule.id);
    setType(rule.type);
    setAmount(String(rule.amountMinor / 100));
    setPayee(rule.payee ?? rule.note ?? "");
    setFrequency(rule.frequency);
    setNextRunDate(rule.nextRunDate);
    setAccountId(rule.accountId);
    setToAccountId(rule.toAccountId ?? "");
    setCategoryId(rule.categoryId ?? "");
    setFormError(null);
    setModalOpen(true);
  };

  const handleLogNow = async (rule: RecurringRule) => {
    if (rule.nextRunDate !== todayStr) {
      setError(`The due date (${rule.nextRunDate}) is not today.`);
      return;
    }

    setBusyId(rule.id);
    setError(null);
    try {
      await apiFetch(`/api/recurring/${rule.id}/run`, {
        method: "POST",
        body: JSON.stringify({ today: todayStr }),
      });
      await Promise.all([loadRules(), onTransactionsChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log recurring transaction.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSave = async () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError("Enter a valid amount.");
      return;
    }
    if (!accounts.some((account) => account.id === accountId)) {
      setFormError("Choose an account.");
      return;
    }
    if (type === "transfer" && (!toAccountId || toAccountId === accountId)) {
      setFormError("Choose a different destination account.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRunDate)) {
      setFormError("Enter the next run date as YYYY-MM-DD.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        type,
        amountMinor: Math.round(numericAmount * 100),
        accountId,
        toAccountId: type === "transfer" ? toAccountId : null,
        categoryId: type === "transfer" ? null : categoryId || null,
        payee: payee.trim() || null,
        ...(editingId ? {} : { note: null }),
        frequency,
        nextRunDate,
      };
      await apiFetch(
        editingId ? `/api/recurring/${editingId}` : "/api/recurring",
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        }
      );
      setModalOpen(false);
      setEditingId(null);
      await loadRules();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not save recurring rule."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingRule) return;
    const id = deletingRule.id;
    setBusyId(id);
    try {
      await apiFetch(`/api/recurring/${id}`, { method: "DELETE" });
      setDeletingRule(null);
      await loadRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete rule.");
      setDeletingRule(null);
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
            Fixed weekly, 30-day, monthly, or yearly transactions.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openAddModal}
          style={[styles.button, { borderColor: theme.line }]}
        >
          <Text style={[styles.buttonText, { color: theme.ink }]}>+ Add rule</Text>
        </Pressable>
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
                    {FREQUENCY_LABELS[rule.frequency]} · Due {rule.nextRunDate}
                  </Text>
                </View>

                <View style={styles.actions}>
                  <Text style={[styles.amount, { color: amountColor }]}>
                    {amountPrefix}
                    {formatMinorLK(rule.amountMinor)}
                  </Text>
                  <View style={styles.actionButtons}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === rule.id}
                      onPress={() => handleLogNow(rule)}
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
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === rule.id}
                      onPress={() => openEditModal(rule)}
                      style={[
                        styles.actionButton,
                        { borderColor: theme.line },
                        busyId === rule.id && styles.disabled,
                      ]}
                    >
                      <Text style={[styles.actionButtonText, { color: theme.ink }]}>
                        Edit
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busyId === rule.id}
                      onPress={() => setDeletingRule(rule)}
                      style={[
                        styles.actionButton,
                        { borderColor: theme.line },
                        busyId === rule.id && styles.disabled,
                      ]}
                    >
                      <Text style={[styles.actionButtonText, { color: theme.ink }]}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {error && <Text style={[styles.error, { color: theme.over }]}>{error}</Text>}

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setModalOpen(false)}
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
                  {editingId ? "Edit recurring bill" : "New recurring bill"}
                </Text>
                <Pressable
                  onPress={() => setModalOpen(false)}
                  style={[styles.button, { borderColor: theme.line }]}
                >
                  <Text style={[styles.buttonText, { color: theme.muted }]}>
                    Close
                  </Text>
                </Pressable>
              </View>

              <View style={styles.chipRow}>
                {(["expense", "income", "transfer"] as const).map((option) => {
                  const selected = type === option;
                  return (
                    <Pressable
                      key={option}
                      onPress={() => {
                        setType(option);
                        if (option !== "transfer") {
                          setCategoryId(
                            categories.find(
                              (category) => category.type === option
                            )?.id ?? ""
                          );
                        }
                      }}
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
                        {option[0]?.toUpperCase()}
                        {option.slice(1)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  accessibilityLabel="Recurring amount"
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  value={amount}
                  onChangeText={setAmount}
                  style={[styles.amountInput, { color: theme.ink }]}
                />
              </View>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Frequency
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chipRow}>
                  {FREQUENCY_OPTIONS.map((option) => {
                    const selected = frequency === option.key;
                    return (
                      <Pressable
                        key={option.key}
                        onPress={() => setFrequency(option.key)}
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
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Account
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chipRow}>
                  {accounts.map((account) => {
                    const selected = account.id === accountId;
                    return (
                      <Pressable
                        key={account.id}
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

              {type === "transfer" ? (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                    Destination account
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipRow}>
                      {accounts.map((account) => {
                        const selected = account.id === toAccountId;
                        return (
                          <Pressable
                            key={account.id}
                            onPress={() => setToAccountId(account.id)}
                            style={[
                              styles.chip,
                              {
                                borderColor: selected ? theme.ink : theme.line,
                                backgroundColor: selected
                                  ? theme.ink
                                  : "transparent",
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
                </>
              ) : (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                    Category (optional)
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.chipRow}>
                      {[
                        { id: "", name: "No category" },
                        ...categories.filter(
                          (category) => category.type === type
                        ),
                      ].map((category) => {
                        const selected = category.id === categoryId;
                        return (
                          <Pressable
                            key={category.id || "none"}
                            onPress={() => setCategoryId(category.id)}
                            style={[
                              styles.chip,
                              {
                                borderColor: selected ? theme.ink : theme.line,
                                backgroundColor: selected
                                  ? theme.ink
                                  : "transparent",
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                { color: selected ? theme.paper : theme.ink },
                              ]}
                            >
                              {category.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </>
              )}

              <View style={styles.inputRow}>
                <TextInput
                  accessibilityLabel="Next run date"
                  value={nextRunDate}
                  onChangeText={setNextRunDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.muted}
                  style={[
                    styles.input,
                    { borderColor: theme.line, color: theme.ink, flex: 1 },
                  ]}
                />
                <TextInput
                  accessibilityLabel="Payee or title"
                  value={payee}
                  onChangeText={setPayee}
                  placeholder="Payee / title"
                  placeholderTextColor={theme.muted}
                  style={[
                    styles.input,
                    { borderColor: theme.line, color: theme.ink, flex: 1.4 },
                  ]}
                />
              </View>

              {formError && (
                <Text style={[styles.error, { color: theme.over, marginTop: 8 }]}>
                  {formError}
                </Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setModalOpen(false)}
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
                  disabled={saving}
                  onPress={handleSave}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                    saving && styles.disabled,
                  ]}
                >
                  <Text style={{ color: theme.paper, fontWeight: "600" }}>
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Save changes"
                        : "Save rule"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={Boolean(deletingRule)}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setDeletingRule(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View
            style={[
              styles.confirmCard,
              { backgroundColor: theme.surface, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.title, { color: theme.ink }]}>
              Delete recurring bill?
            </Text>
            <Text style={[styles.confirmText, { color: theme.muted }]}>
              “{deletingRule?.payee || deletingRule?.note || "Recurring item"}” will
              be removed and its scheduled reminder cancelled.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeletingRule(null)}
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
                disabled={busyId === deletingRule?.id}
                onPress={handleConfirmDelete}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.over, flex: 1 },
                  busyId === deletingRule?.id && styles.disabled,
                ]}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>
                  {busyId === deletingRule?.id ? "Deleting..." : "Delete"}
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
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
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
  actionButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  actionButton: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  actionButtonText: {
    fontSize: 10,
    fontWeight: "500",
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
  inputRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  primaryBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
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
});
