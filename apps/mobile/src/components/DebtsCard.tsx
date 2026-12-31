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
import { formatMinorLK, todayKey, useTheCashTheme } from "../lib/theme";
import type { MobileAccount } from "./BanknoteCard";
import { DatePickerField } from "./DatePickerField";

type DebtItem = {
  id: string;
  direction: "owed_by_me" | "owed_to_me";
  personOrLender: string;
  principalMinor: number;
  paidMinor: number;
  startDate: string;
  dueDate: string | null;
  accountId: string | null;
  note: string | null;
};

type Props = {
  accounts: readonly MobileAccount[];
  refreshTrigger: number;
  onTransactionsChanged: () => Promise<void>;
};

export function DebtsCard({
  accounts,
  refreshTrigger,
  onTransactionsChanged,
}: Props) {
  const theme = useTheCashTheme();
  const insets = useSafeAreaInsets();
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [direction, setDirection] =
    useState<DebtItem["direction"]>("owed_by_me");
  const [personOrLender, setPersonOrLender] = useState("");
  const [principal, setPrincipal] = useState("");
  const [startDate, setStartDate] = useState(todayKey());
  const [dueDate, setDueDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [note, setNote] = useState("");
  const [payingDebt, setPayingDebt] = useState<DebtItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payAccountId, setPayAccountId] = useState("");
  const [deletingDebt, setDeletingDebt] = useState<DebtItem | null>(null);

  const loadDebts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ items: DebtItem[] }>("/api/debts");
      setDebts(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load debts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDebts();
  }, [loadDebts, refreshTrigger]);

  const openAddModal = () => {
    setEditingDebt(null);
    setDirection("owed_by_me");
    setPersonOrLender("");
    setPrincipal("");
    setStartDate(todayKey());
    setDueDate("");
    setAccountId("");
    setNote("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (debt: DebtItem) => {
    setEditingDebt(debt);
    setDirection(debt.direction);
    setPersonOrLender(debt.personOrLender);
    setPrincipal(String(debt.principalMinor / 100));
    setStartDate(debt.startDate);
    setDueDate(debt.dueDate ?? "");
    setAccountId(debt.accountId ?? "");
    setNote(debt.note ?? "");
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const amount = Number(principal);
    if (!personOrLender.trim() || !Number.isFinite(amount) || amount <= 0) {
      setFormError("Enter a name and valid amount.");
      return;
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      setFormError("Enter the due date as YYYY-MM-DD.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await apiFetch(
        editingDebt ? `/api/debts/${editingDebt.id}` : "/api/debts",
        {
          method: editingDebt ? "PATCH" : "POST",
          body: JSON.stringify({
            direction,
            personOrLender: personOrLender.trim(),
            principalMinor: Math.round(amount * 100),
            startDate,
            dueDate: dueDate || null,
            accountId: accountId || null,
            note: note.trim() || null,
          }),
        }
      );
      setModalOpen(false);
      setEditingDebt(null);
      await Promise.all([loadDebts(), onTransactionsChanged()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save debt.");
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async () => {
    if (!payingDebt) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError("Enter a valid payment amount.");
      return;
    }

    setBusyId(payingDebt.id);
    setPayError(null);
    try {
      await apiFetch(`/api/debts/${payingDebt.id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          amountMinor: Math.round(amount * 100),
          accountId: payAccountId || null,
        }),
      });
      setPayingDebt(null);
      setPayAmount("");
      await Promise.all([
        loadDebts(),
        payAccountId ? onTransactionsChanged() : Promise.resolve(),
      ]);
    } catch (err) {
      setPayError(
        err instanceof Error ? err.message : "Could not record payment."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDebt) return;
    setBusyId(deletingDebt.id);
    setError(null);
    try {
      await apiFetch(`/api/debts/${deletingDebt.id}`, { method: "DELETE" });
      setDeletingDebt(null);
      await loadDebts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete debt.");
      setDeletingDebt(null);
    } finally {
      setBusyId(null);
    }
  };

  const renderAccountChips = (
    selectedId: string,
    onSelect: (id: string) => void,
    includeNone: boolean
  ) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.chipRow}>
        {includeNone && (
          <Pressable
            onPress={() => onSelect("")}
            style={[
              styles.chip,
              {
                borderColor: selectedId ? theme.line : theme.ink,
                backgroundColor: selectedId ? "transparent" : theme.ink,
              },
            ]}
          >
            <Text
              style={{
                color: selectedId ? theme.ink : theme.paper,
                fontSize: 12,
              }}
            >
              Track only
            </Text>
          </Pressable>
        )}
        {accounts.map((account) => {
          const selected = selectedId === account.id;
          return (
            <Pressable
              key={account.id}
              onPress={() => onSelect(account.id)}
              style={[
                styles.chip,
                {
                  borderColor: selected ? theme.ink : theme.line,
                  backgroundColor: selected ? theme.ink : "transparent",
                },
              ]}
            >
              <Text
                style={{
                  color: selected ? theme.paper : theme.ink,
                  fontSize: 12,
                }}
              >
                {account.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );

  return (
    <View style={[styles.section, { borderTopColor: theme.line }]}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <Text style={[styles.title, { color: theme.ink }]}>
            Debts &amp; Loans
          </Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            Track money you owe and money owed to you.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={openAddModal}
          style={[styles.button, { borderColor: theme.line }]}
        >
          <Text style={[styles.buttonText, { color: theme.ink }]}>
            + Add debt
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          Loading debts...
        </Text>
      ) : debts.length === 0 ? (
        <Text style={[styles.message, { color: theme.muted }]}>
          No debts or loans yet.
        </Text>
      ) : (
        <View style={styles.list}>
          {debts.map((debt) => {
            const remainingMinor = Math.max(
              0,
              debt.principalMinor - debt.paidMinor
            );
            const percent =
              debt.principalMinor > 0
                ? Math.min(100, (debt.paidMinor / debt.principalMinor) * 100)
                : 0;
            const settled = remainingMinor === 0;

            return (
              <View
                key={debt.id}
                style={[styles.debt, { borderBottomColor: theme.line }]}
              >
                <View style={styles.debtHeading}>
                  <Text
                    numberOfLines={1}
                    style={[styles.person, { color: theme.ink }]}
                  >
                    {debt.personOrLender}
                  </Text>
                  <Text style={[styles.remaining, { color: theme.muted }]}>
                    Rs {formatMinorLK(remainingMinor)} left
                  </Text>
                </View>
                <View style={styles.labelRow}>
                  <Text
                    style={[
                      styles.direction,
                      { backgroundColor: theme.line, color: theme.ink },
                    ]}
                  >
                    {debt.direction === "owed_by_me" ? "I owe" : "Owed to me"}
                  </Text>
                  {debt.dueDate && (
                    <Text style={[styles.meta, { color: theme.muted }]}>
                      Due {debt.dueDate}
                    </Text>
                  )}
                </View>
                <Text style={[styles.meta, { color: theme.muted }]}>
                  {debt.direction === "owed_to_me" ? "Lent" : "Borrowed"}{" "}
                  {debt.startDate}
                </Text>
                {debt.note ? (
                  <Text style={[styles.meta, { color: theme.muted }]}>
                    {debt.note}
                  </Text>
                ) : null}
                <View style={[styles.track, { backgroundColor: theme.line }]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${percent}%`, backgroundColor: theme.ink },
                    ]}
                  />
                </View>
                <View style={styles.footer}>
                  <Text style={[styles.meta, { color: theme.muted }]}>
                    {settled
                      ? "Settled"
                      : `Paid Rs ${formatMinorLK(debt.paidMinor)} of Rs ${formatMinorLK(debt.principalMinor)}`}
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openEditModal(debt)}
                      style={[styles.button, { borderColor: theme.line }]}
                    >
                      <Text style={[styles.buttonText, { color: theme.muted }]}>
                        Edit
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setDeletingDebt(debt)}
                      style={[styles.button, { borderColor: theme.line }]}
                    >
                      <Text style={[styles.buttonText, { color: theme.over }]}>
                        Delete
                      </Text>
                    </Pressable>
                    {!settled && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setPayingDebt(debt);
                          setPayAmount("");
                          setPayAccountId(
                            debt.accountId ?? accounts[0]?.id ?? ""
                          );
                          setPayError(null);
                        }}
                        style={[styles.button, { borderColor: theme.ink }]}
                      >
                        <Text style={[styles.buttonText, { color: theme.ink }]}>
                          Pay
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
                  {editingDebt ? "Edit debt / loan" : "New debt / loan"}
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
                {(
                  [
                    ["owed_by_me", "I owe someone"],
                    ["owed_to_me", "Someone owes me"],
                  ] as const
                ).map(([key, label]) => {
                  const selected = direction === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setDirection(key)}
                      style={[
                        styles.chip,
                        {
                          borderColor: selected ? theme.ink : theme.line,
                          backgroundColor: selected ? theme.ink : "transparent",
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? theme.paper : theme.ink,
                          fontSize: 12,
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                accessibilityLabel="Person or lender"
                maxLength={100}
                placeholder="Person or lender"
                placeholderTextColor={theme.muted}
                value={personOrLender}
                onChangeText={setPersonOrLender}
                style={[
                  styles.input,
                  { borderColor: theme.line, color: theme.ink, marginTop: 12 },
                ]}
              />
              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  accessibilityLabel="Debt amount"
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  value={principal}
                  onChangeText={setPrincipal}
                  style={[styles.amountInput, { color: theme.ink }]}
                />
              </View>
              <DatePickerField
                label={direction === "owed_to_me" ? "Date lent" : "Date borrowed"}
                value={startDate}
                onChange={setStartDate}
              />
              <DatePickerField
                label="Due date (payback, optional)"
                value={dueDate}
                onChange={setDueDate}
                allowClear
              />
              <Text style={[styles.fieldLabel, { color: theme.muted }]}>
                Account (deduct from / add to)
              </Text>
              {renderAccountChips(accountId, setAccountId, true)}
              <Text style={[styles.meta, { color: theme.muted }]}>
                Track only leaves balances unchanged; choosing an account records
                the initial borrow/lend.
              </Text>
              <TextInput
                accessibilityLabel="Debt note"
                maxLength={300}
                placeholder="Note (optional)"
                placeholderTextColor={theme.muted}
                value={note}
                onChangeText={setNote}
                style={[styles.input, { borderColor: theme.line }]}
              />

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
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void handleSave()}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                    saving && styles.disabled,
                  ]}
                >
                  <Text style={{ color: theme.paper, fontWeight: "600" }}>
                    {saving ? "Saving..." : editingDebt ? "Save changes" : "Save debt"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={payingDebt !== null}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setPayingDebt(null)}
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
                Record payment
              </Text>
              <Pressable
                onPress={() => setPayingDebt(null)}
                style={[styles.button, { borderColor: theme.line }]}
              >
                <Text style={[styles.buttonText, { color: theme.muted }]}>
                  Close
                </Text>
              </Pressable>
            </View>
            <Text style={[styles.subtitle, { color: theme.muted, marginTop: 4 }]}>
              {payingDebt?.personOrLender}
            </Text>
            <View style={styles.amountRow}>
              <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
              <TextInput
                accessibilityLabel="Payment amount"
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={theme.muted}
                value={payAmount}
                onChangeText={setPayAmount}
                style={[styles.amountInput, { color: theme.ink }]}
              />
            </View>
            <Text style={[styles.fieldLabel, { color: theme.muted }]}>
              Account for transaction
            </Text>
            {renderAccountChips(payAccountId, setPayAccountId, true)}
            {payError && (
              <Text style={[styles.error, { color: theme.over, marginTop: 8 }]}>
                {payError}
              </Text>
            )}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setPayingDebt(null)}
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
                disabled={busyId === payingDebt?.id}
                onPress={() => void handlePay()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.ink, flex: 2 },
                  busyId === payingDebt?.id && styles.disabled,
                ]}
              >
                <Text style={{ color: theme.paper, fontWeight: "600" }}>
                  {busyId === payingDebt?.id ? "Saving..." : "Record payment"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={deletingDebt !== null}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setDeletingDebt(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View
            style={[
              styles.confirmCard,
              { backgroundColor: theme.surface, borderColor: theme.line },
            ]}
          >
            <Text style={[styles.title, { color: theme.ink }]}>
              Delete debt / loan?
            </Text>
            <Text style={[styles.confirmText, { color: theme.muted }]}>
              “{deletingDebt?.personOrLender}” will be removed from your debts.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setDeletingDebt(null)}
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
                disabled={busyId === deletingDebt?.id}
                onPress={() => void handleConfirmDelete()}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.over, flex: 1 },
                  busyId === deletingDebt?.id && styles.disabled,
                ]}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>
                  {busyId === deletingDebt?.id ? "Deleting..." : "Delete"}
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
    gap: 8,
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
    gap: 12,
  },
  debt: {
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  debtHeading: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
  },
  person: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
  },
  remaining: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  direction: {
    overflow: "hidden",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    fontSize: 10,
    fontWeight: "600",
  },
  meta: {
    fontSize: 11,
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
    gap: 8,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 6,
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
  fieldLabel: {
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    marginTop: 10,
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#888",
    marginTop: 12,
    marginBottom: 10,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 18,
    fontVariant: ["tabular-nums"],
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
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
  confirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 20,
  },
  confirmCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 20,
    gap: 12,
  },
  confirmText: {
    fontSize: 14,
  },
});
