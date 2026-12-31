import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  useWindowDimensions,
  View,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as NavigationBar from "expo-navigation-bar";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import Svg, { Circle, Line, Path, Polyline } from "react-native-svg";
import {
  getBankSmsPermissionStatus,
  requestBankSmsPermissions,
  type PrefillTxPayload,
} from "./src/lib/bankSmsWatcher";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  accountBalance,
  buildCategoryColorMap,
  buildDailySpendingSeries,
  monthlySummary,
} from "@hashthecash/shared-finance";
import {
  ACCOUNT_TYPES,
  BANKNOTE_COLOR_PRESETS,
} from "@hashthecash/shared-validation";
import {
  apiFetch,
  API_URL,
  getStoredUser,
  getToken,
  signInEmail,
  signOutMobile,
  signUpEmail,
  type StoredUser,
} from "./src/lib/api";
import {
  currentMonthKey,
  formatDayHeading,
  formatMinorLK,
  formatMonthHeading,
  getBanknoteColors,
  loadThemePreference,
  shiftMonthKey,
  todayKey,
  useThemePreference,
  useTheCashTheme,
} from "./src/lib/theme";
import { BanknoteCard, type MobileAccount } from "./src/components/BanknoteCard";
import { DatePickerField } from "./src/components/DatePickerField";
import { RecurringBillsCard } from "./src/components/RecurringBillsCard";
import { SavingsGoalsCard } from "./src/components/SavingsGoalsCard";
import { DebtsCard } from "./src/components/DebtsCard";

const LAST_HANDLED_NOTIF_KEY = "thecash_last_handled_sms_notif_id";

SplashScreen.preventAutoHideAsync().catch(() => {});

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ApiAccount = {
  id: string;
  name: string;
  type: string;
  openingBalanceMinor: number;
  color?: string | null;
};

type ApiCategory = {
  id: string;
  name: string;
  type: "income" | "expense";
};

type ApiBudget = {
  id: string;
  categoryId: string;
  month: string;
  limitMinor: number;
};

type ApiTransaction = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  payee: string | null;
  note: string | null;
  date: string;
};

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  cash: "Cash",
  bank: "Bank",
  wallet: "Wallet",
  credit_card: "Credit card",
  savings: "Savings",
};

const THEME_LABELS = {
  system: "System default",
  light: "Light",
  dark: "Dark",
} as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

function createDoughnutSlicePath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  // Clamp full 360° single-category ring slightly below 360 so SVG arc commands render cleanly
  const sweep = Math.min(endDeg - startDeg, 359.95);
  const actualEnd = startDeg + sweep;
  const largeArc = sweep > 180 ? 1 : 0;

  const p1 = { x: cx + outerR * Math.cos(toRad(startDeg)), y: cy + outerR * Math.sin(toRad(startDeg)) };
  const p2 = { x: cx + outerR * Math.cos(toRad(actualEnd)), y: cy + outerR * Math.sin(toRad(actualEnd)) };
  const p3 = { x: cx + innerR * Math.cos(toRad(actualEnd)), y: cy + innerR * Math.sin(toRad(actualEnd)) };
  const p4 = { x: cx + innerR * Math.cos(toRad(startDeg)), y: cy + innerR * Math.sin(toRad(startDeg)) };

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function MainApp() {
  const theme = useTheCashTheme();
  const [themePref, setThemePref] = useThemePreference();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const cardHeight = Math.max(0, screenWidth - 40) / 1.586;
  const cardStackOverlap = Math.max(0, cardHeight - 40);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const splashOpacity = useMemo(() => new Animated.Value(1), []);
  const [smsListenerActive, setSmsListenerActive] = useState(false);
  const [selectedChartCatId, setSelectedChartCatId] = useState<string | null>(null);
  const dailyScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Manage Categories modal state
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [catTabType, setCatTabType] = useState<"expense" | "income">("expense");
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  // Login / Sign-up form state
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<
    "Bug" | "Feature Request" | "Complaint"
  >("Bug");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Navigation & month state
  const [tab, setTab] = useState<
    "home" | "dashboard" | "budgets" | "accounts" | "settings"
  >("home");
  const [user, setUser] = useState<StoredUser | null>(null);
  const [month, setMonth] = useState<string>(() => currentMonthKey());
  const [loading, setLoading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedDailyDate, setSelectedDailyDate] = useState<string | null>(null);

  useEffect(() => {
    getBankSmsPermissionStatus().then(setSmsListenerActive).catch(() => {});
  }, [tab]);

  useEffect(() => {
    const handlingNotificationIds = new Set<string>();
    const applyPrefill = (p: PrefillTxPayload) => {
      setFormError(null);
      setShowSms(false);
      setSmsText("");
      setTxType(p.type);
      setAmount(String(Math.abs(p.amountMinor) / 100));
      if (p.suggestedAccountId) setAccountId(p.suggestedAccountId);
      if (p.suggestedCategoryId) setCategoryId(p.suggestedCategoryId);
      setNote(p.payee ?? `SMS (${p.bank})`);
      setTab("home");
      setAddOpen(true);
    };

    const handleNotificationResponse = async (
      res: Notifications.NotificationResponse | null
    ) => {
      if (!res) return;
      const notifId = res.notification.request.identifier;
      const data = res.notification.request.content.data as
        | { action?: string; prefill?: PrefillTxPayload }
        | undefined;
      if (data?.action !== "prefill_tx" || !data.prefill) return;
      if (handlingNotificationIds.has(notifId)) return;

      handlingNotificationIds.add(notifId);
      try {
        const lastHandledId = await SecureStore.getItemAsync(
          LAST_HANDLED_NOTIF_KEY
        );
        if (lastHandledId === notifId) return;

        await SecureStore.setItemAsync(LAST_HANDLED_NOTIF_KEY, notifId);
        applyPrefill(data.prefill);
        await Notifications.clearLastNotificationResponseAsync().catch(() => {});
      } finally {
        handlingNotificationIds.delete(notifId);
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then(handleNotificationResponse)
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      handleNotificationResponse(res).catch(() => {});
    });

    return () => sub.remove();
  }, []);

  const [rawAccounts, setRawAccounts] = useState<ApiAccount[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [budgets, setBudgets] = useState<ApiBudget[]>([]);
  const [transactions, setTransactions] = useState<ApiTransaction[]>([]);
  const [budgetSectionsRefresh, setBudgetSectionsRefresh] = useState(0);

  // Add transaction modal state
  const [addOpen, setAddOpen] = useState(false);
  const [txType, setTxType] = useState<"expense" | "income" | "transfer">("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [note, setNote] = useState("");
  const [txDate, setTxDate] = useState(todayKey());
  const [smsText, setSmsText] = useState("");
  const [showSms, setShowSms] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit transaction modal state
  const [editingTx, setEditingTx] = useState<ApiTransaction | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editAccountId, setEditAccountId] = useState("");
  const [editToAccountId, setEditToAccountId] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [editBusy, setEditBusy] = useState(false);

  // Budget limit modal state
  const [budgetTarget, setBudgetTarget] = useState<{
    categoryId: string;
    categoryName: string;
    budgetId: string | null;
    limitMinor: number;
  } | null>(null);
  const [budgetInput, setBudgetInput] = useState("");
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [budgetBusy, setBudgetBusy] = useState(false);

  // Create account modal state
  const [createAccOpen, setCreateAccOpen] = useState(false);
  const [newAccName, setNewAccName] = useState("");
  const [newAccType, setNewAccType] =
    useState<(typeof ACCOUNT_TYPES)[number]>("bank");
  const [newAccOpening, setNewAccOpening] = useState("");
  const [newAccColor, setNewAccColor] = useState<string>(
    BANKNOTE_COLOR_PRESETS[0].key
  );
  const [createAccError, setCreateAccError] = useState<string | null>(null);
  const [createAccBusy, setCreateAccBusy] = useState(false);

  // Edit account modal state
  const [editingAcc, setEditingAcc] = useState<MobileAccount | null>(null);
  const [editAccName, setEditAccName] = useState("");
  const [editAccOpening, setEditAccOpening] = useState("");
  const [editAccColor, setEditAccColor] = useState<string>(
    BANKNOTE_COLOR_PRESETS[0].key
  );
  const [editAccError, setEditAccError] = useState<string | null>(null);
  const [editAccBusy, setEditAccBusy] = useState(false);

  const today = todayKey();

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [accs, cats, buds, txs] = await Promise.all([
        apiFetch<ApiAccount[]>("/api/accounts"),
        apiFetch<ApiCategory[]>("/api/categories"),
        apiFetch<ApiBudget[]>(`/api/budgets?month=${month}`),
        apiFetch<ApiTransaction[]>("/api/transactions"),
      ]);
      setIsOffline(false);
      const orderedAccs =
        txs.length > 0
          ? (() => {
              const latestAccountId = txs[0].toAccountId ?? txs[0].accountId;
              return [...accs].sort((a, b) =>
                a.id === latestAccountId ? -1 : b.id === latestAccountId ? 1 : 0
              );
            })()
          : accs;
      setRawAccounts(orderedAccs);
      setCategories(cats);
      setBudgets(buds);
      setTransactions(txs);
    } catch (err) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        setAuthed(false);
      } else if (
        err instanceof Error &&
        /network request failed|network error|failed to fetch|fetch failed/i.test(
          err.message
        )
      ) {
        setIsOffline(true);
      }
    } finally {
      setLoading(false);
    }
  }, [month]);

  const exportData = async (format: "csv" | "json") => {
    setExportBusy(true);
    try {
      const token = await getToken();
      const path =
        format === "json" ? "/api/backup" : "/api/transactions/export";
      const response = await fetch(`${API_URL}${path}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(
          error?.error ?? `Could not export data (${response.status}).`
        );
      }

      const contents = await response.text();
      const extension = format === "json" ? "json" : "csv";
      const filename =
        format === "json"
          ? `thecash-backup-${todayKey()}.${extension}`
          : `thecash-transactions-${todayKey()}.${extension}`;
      const cacheDirectory = FileSystem.cacheDirectory;
      if (!cacheDirectory) {
        throw new Error("File storage is unavailable on this device.");
      }
      const fileUri = `${cacheDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(fileUri, contents, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is unavailable on this device.");
      }
      await Sharing.shareAsync(fileUri, {
        mimeType: format === "json" ? "application/json" : "text/csv",
        dialogTitle: format === "json" ? "Export backup" : "Export transactions",
      });
    } catch (err) {
      Alert.alert(
        "Export failed",
        err instanceof Error ? err.message : "Could not export data."
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handlePullToRefresh = useCallback(async () => {
    setBudgetSectionsRefresh((current) => current + 1);
    await loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadThemePreference().catch((err) => {
      console.warn("[Theme] Could not load saved preference:", err);
    });
  }, []);

  useEffect(() => {
    getToken().then((token) => {
      const ok = Boolean(token);
      setAuthed(ok);
      // Hide the native splash immediately so our seamless code overlay (icon + #TheCash) shows
      SplashScreen.hideAsync().catch(() => {});

      if (ok) {
        loadAll();
        getStoredUser().then(setUser);
      }

      // Brief pause so #TheCash text is readable, then fade out cleanly
      const timer = setTimeout(() => {
        Animated.timing(splashOpacity, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }).start(() => setShowSplash(false));
      }, 650);

      return () => clearTimeout(timer);
    });
  }, [loadAll, splashOpacity]);

  const monthTxs = useMemo(
    () => transactions.filter((t) => t.date.startsWith(month)),
    [transactions, month]
  );

  const summary = useMemo(
    () => monthlySummary(month, transactions),
    [month, transactions]
  );

  const accounts: MobileAccount[] = useMemo(() => {
    return rawAccounts.map((acc, idx) => {
      let monthInMinor = 0;
      let monthOutMinor = 0;
      for (const tx of monthTxs) {
        if (tx.type === "income" && tx.accountId === acc.id) {
          monthInMinor += tx.amountMinor;
        } else if (tx.type === "expense" && tx.accountId === acc.id) {
          monthOutMinor += tx.amountMinor;
        } else if (tx.type === "transfer") {
          if (tx.accountId === acc.id) monthOutMinor += tx.amountMinor;
          if (tx.toAccountId === acc.id) monthInMinor += tx.amountMinor;
        }
      }
      return {
        ...acc,
        balanceMinor: accountBalance(acc.id, acc.openingBalanceMinor, transactions),
        monthInMinor,
        monthOutMinor,
        colors: getBanknoteColors(acc, idx),
      };
    });
  }, [rawAccounts, monthTxs, transactions]);

  const totalBalanceMinor = useMemo(
    () => accounts.reduce((sum, a) => sum + a.balanceMinor, 0),
    [accounts]
  );

  const totalBudgetLimitMinor = useMemo(
    () => budgets.reduce((sum, b) => sum + b.limitMinor, 0),
    [budgets]
  );

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  async function handleAuthSubmit() {
    setAuthError(null);
    if (authMode === "signup" && !fullName.trim()) {
      setAuthError("Enter your name.");
      return;
    }
    if (!email.trim() || !password) {
      setAuthError("Enter your email and password.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        await signUpEmail(fullName.trim(), email.trim(), password);
      } else {
        await signInEmail(email.trim(), password);
      }
      setAuthed(true);
      getStoredUser().then(setUser);
      await loadAll();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : authMode === "signup"
            ? "Sign up failed."
            : "Sign in failed."
      );
    } finally {
      setAuthBusy(false);
    }
  }

  function openAddModal() {
    setFormError(null);
    setAmount("");
    setNote("");
    setTxDate(today);
    setShowSms(false);
    setSmsText("");
    setTxType("expense");
    const defAcc =
      (selectedAccountId && accounts.find((a) => a.id === selectedAccountId)?.id) ||
      accounts[0]?.id ||
      "";
    setAccountId(defAcc);
    setToAccountId(accounts.find((a) => a.id !== defAcc)?.id ?? "");
    setCategoryId(categories.find((c) => c.type === "expense")?.id ?? "");
    setAddOpen(true);
  }

  function openEditModal(tx: ApiTransaction) {
    setEditError(null);
    setEditingTx(tx);
    setEditAmount(String(tx.amountMinor / 100));
    setEditAccountId(tx.accountId);
    setEditToAccountId(tx.toAccountId ?? "");
    setEditCategoryId(tx.categoryId ?? "");
    setEditDate(tx.date);
    setEditNote(tx.note ?? tx.payee ?? "");
  }

  function openBudgetModal(
    categoryId: string,
    categoryName: string,
    existing: ApiBudget | undefined
  ) {
    setBudgetError(null);
    setBudgetTarget({
      categoryId,
      categoryName,
      budgetId: existing?.id ?? null,
      limitMinor: existing?.limitMinor ?? 0,
    });
    setBudgetInput(existing && existing.limitMinor > 0 ? String(existing.limitMinor / 100) : "");
  }

  function openCreateAccountModal() {
    setCreateAccError(null);
    setNewAccName("");
    setNewAccType("bank");
    setNewAccOpening("");
    setNewAccColor(BANKNOTE_COLOR_PRESETS[0].key);
    setCreateAccOpen(true);
  }

  function openEditAccountModal(acc: MobileAccount) {
    setEditAccError(null);
    setEditingAcc(acc);
    setEditAccName(acc.name);
    setEditAccOpening(String(acc.openingBalanceMinor / 100));
    setEditAccColor(
      (acc as MobileAccount & { color?: string | null }).color ??
        BANKNOTE_COLOR_PRESETS[0].key
    );
  }

  async function handleSendFeedback() {
    const details = feedbackMessage.trim();
    if (!details) {
      setFeedbackError("Enter a few details before sending.");
      return;
    }

    const subject = encodeURIComponent(`[#TheCash] ${feedbackType}`);
    const body = encodeURIComponent(
      `Platform: Android\nUser: ${user?.email ?? "Unknown"}\nType: ${feedbackType}\n\nDetails:\n${details}`
    );
    try {
      await Linking.openURL(
        `mailto:shamilshiraj01@gmail.com?subject=${subject}&body=${body}`
      );
      setFeedbackOpen(false);
      setFeedbackMessage("");
      setFeedbackError(null);
    } catch {
      Alert.alert(
        "Could not open email app",
        "Send feedback to shamilshiraj01@gmail.com"
      );
    }
  }

  async function handleParseSms() {
    if (!smsText.trim()) return;
    setFormError(null);
    setSaving(true);
    try {
      const data = await apiFetch<{
        parsed: {
          type: "expense" | "income" | "transfer";
          amountMinor: number;
          payee: string | null;
          bank: string;
        };
        suggestedAccountId: string | null;
        suggestedCategoryId: string | null;
      }>("/api/transactions/parse-sms", {
        method: "POST",
        body: JSON.stringify({ rawText: smsText, fallbackDate: today }),
      });
      setTxType(data.parsed.type);
      setAmount(String(data.parsed.amountMinor / 100));
      if (data.suggestedAccountId) setAccountId(data.suggestedAccountId);
      if (data.suggestedCategoryId) setCategoryId(data.suggestedCategoryId);
      setNote(data.parsed.payee ?? `SMS (${data.parsed.bank})`);
      setShowSms(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not read SMS.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTx() {
    setFormError(null);
    const parsed = Number.parseFloat(amount);
    const amountMinor = Math.round((Number.isFinite(parsed) ? parsed : 0) * 100);
    if (amountMinor <= 0) {
      setFormError("Enter an amount above 0.");
      return;
    }
    if (txType === "transfer" && (!toAccountId || accountId === toAccountId)) {
      setFormError("Choose two different accounts.");
      return;
    }

    const selectedAcc = accounts.find((a) => a.id === accountId);
    if (
      selectedAcc &&
      selectedAcc.type !== "credit_card" &&
      (txType === "expense" || txType === "transfer") &&
      amountMinor > selectedAcc.balanceMinor
    ) {
      setFormError(
        `Insufficient balance in ${selectedAcc.name} (Rs ${formatMinorLK(Math.max(0, selectedAcc.balanceMinor))} available).`
      );
      return;
    }

    setSaving(true);
    try {
      const payload =
        txType === "transfer"
          ? {
              type: "transfer",
              amountMinor,
              accountId,
              toAccountId,
              date: txDate.trim() || today,
              note: note.trim() || null,
            }
          : {
              type: txType,
              amountMinor,
              accountId,
              categoryId,
              date: txDate.trim() || today,
              payee: note.trim() || null,
              note: note.trim() || null,
            };

      await apiFetch("/api/transactions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAddOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateTx() {
    if (!editingTx) return;
    setEditError(null);

    const parsed = Number.parseFloat(editAmount);
    const amountMinor = Math.round((Number.isFinite(parsed) ? parsed : 0) * 100);
    if (amountMinor <= 0) {
      setEditError("Enter an amount above 0.");
      return;
    }
    if (
      editingTx.type === "transfer" &&
      (!editToAccountId || editAccountId === editToAccountId)
    ) {
      setEditError("Choose two different accounts.");
      return;
    }

    const selectedAcc = accounts.find((a) => a.id === editAccountId);
    if (
      selectedAcc &&
      selectedAcc.type !== "credit_card" &&
      (editingTx.type === "expense" || editingTx.type === "transfer")
    ) {
      const available =
        selectedAcc.balanceMinor +
        (editingTx.accountId === selectedAcc.id ? editingTx.amountMinor : 0);
      if (amountMinor > available) {
        setEditError(
          `Insufficient balance in ${selectedAcc.name} (Rs ${formatMinorLK(Math.max(0, available))} available).`
        );
        return;
      }
    }

    setEditBusy(true);
    try {
      const payload =
        editingTx.type === "transfer"
          ? {
              amountMinor,
              accountId: editAccountId,
              toAccountId: editToAccountId,
              date: editDate,
              note: editNote.trim() || null,
            }
          : {
              amountMinor,
              accountId: editAccountId,
              categoryId: editCategoryId,
              date: editDate,
              payee: editNote.trim() || null,
              note: editNote.trim() || null,
            };

      await apiFetch(`/api/transactions/${editingTx.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setEditingTx(null);
      await loadAll();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleDeleteTx() {
    if (!editingTx) return;
    setEditError(null);
    setEditBusy(true);
    try {
      await apiFetch(`/api/transactions/${editingTx.id}`, {
        method: "DELETE",
      });
      setEditingTx(null);
      await loadAll();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleSaveBudget() {
    if (!budgetTarget) return;
    setBudgetError(null);

    const parsed = Number.parseFloat(budgetInput || "0");
    const limitMinor = Math.round((Number.isFinite(parsed) ? parsed : 0) * 100);

    setBudgetBusy(true);
    try {
      if (limitMinor <= 0) {
        if (budgetTarget.budgetId) {
          await apiFetch(`/api/budgets/${budgetTarget.budgetId}`, {
            method: "DELETE",
          });
        }
        setBudgetTarget(null);
        await loadAll();
        return;
      }

      await apiFetch("/api/budgets", {
        method: "POST",
        body: JSON.stringify({
          categoryId: budgetTarget.categoryId,
          month,
          limitMinor,
        }),
      });
      setBudgetTarget(null);
      await loadAll();
    } catch (err) {
      setBudgetError(err instanceof Error ? err.message : "Could not save budget.");
    } finally {
      setBudgetBusy(false);
    }
  }

  async function handleCreateAccount() {
    setCreateAccError(null);
    if (!newAccName.trim()) {
      setCreateAccError("Enter an account name.");
      return;
    }
    const parsed = Number.parseFloat(newAccOpening || "0");
    const openingBalanceMinor = Math.round(
      (Number.isFinite(parsed) ? parsed : 0) * 100
    );

    setCreateAccBusy(true);
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          name: newAccName.trim(),
          type: newAccType,
          openingBalanceMinor,
          color: newAccColor,
        }),
      });
      setCreateAccOpen(false);
      await loadAll();
    } catch (err) {
      setCreateAccError(
        err instanceof Error ? err.message : "Could not create account."
      );
    } finally {
      setCreateAccBusy(false);
    }
  }

  async function handleUpdateAccount() {
    if (!editingAcc) return;
    setEditAccError(null);
    if (!editAccName.trim()) {
      setEditAccError("Enter an account name.");
      return;
    }
    const parsed = Number.parseFloat(editAccOpening || "0");
    const openingBalanceMinor = Math.round(
      (Number.isFinite(parsed) ? parsed : 0) * 100
    );

    setEditAccBusy(true);
    try {
      await apiFetch(`/api/accounts/${editingAcc.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editAccName.trim(),
          openingBalanceMinor,
          color: editAccColor,
        }),
      });
      setEditingAcc(null);
      await loadAll();
    } catch (err) {
      setEditAccError(
        err instanceof Error ? err.message : "Could not update account."
      );
    } finally {
      setEditAccBusy(false);
    }
  }

  async function handleDeleteAccount() {
    if (!editingAcc) return;
    setEditAccError(null);
    setEditAccBusy(true);
    try {
      await apiFetch(`/api/accounts/${editingAcc.id}`, {
        method: "DELETE",
      });
      setEditingAcc(null);
      await loadAll();
    } catch (err) {
      setEditAccError(
        err instanceof Error ? err.message : "Could not delete account."
      );
    } finally {
      setEditAccBusy(false);
    }
  }

  async function handleCreateCategory() {
    setCatError(null);
    if (!newCatName.trim()) {
      setCatError("Enter a category name.");
      return;
    }
    setCatBusy(true);
    try {
      await apiFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({
          name: newCatName.trim(),
          type: catTabType,
        }),
      });
      setNewCatName("");
      await loadAll();
    } catch (err) {
      setCatError(
        err instanceof Error ? err.message : "Could not add category."
      );
    } finally {
      setCatBusy(false);
    }
  }

  async function handleRenameCategory(id: string) {
    setCatError(null);
    if (!editCatName.trim()) {
      setCatError("Enter a category name.");
      return;
    }
    setCatBusy(true);
    try {
      await apiFetch(`/api/categories/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editCatName.trim() }),
      });
      setEditingCatId(null);
      await loadAll();
    } catch (err) {
      setCatError(
        err instanceof Error ? err.message : "Could not rename category."
      );
    } finally {
      setCatBusy(false);
    }
  }

  async function handleDeleteCategory(id: string) {
    setCatError(null);
    setCatBusy(true);
    try {
      await apiFetch(`/api/categories/${id}`, { method: "DELETE" });
      if (editingCatId === id) setEditingCatId(null);
      await loadAll();
    } catch (err) {
      setCatError(
        err instanceof Error ? err.message : "Could not delete category."
      );
    } finally {
      setCatBusy(false);
    }
  }

  const visibleTxs = useMemo(() => {
    return selectedAccountId
      ? monthTxs.filter(
          (t) =>
            t.accountId === selectedAccountId ||
            t.toAccountId === selectedAccountId
        )
      : monthTxs;
  }, [monthTxs, selectedAccountId]);

  const groupedByDay = useMemo(() => {
    const sorted = [...visibleTxs].sort((a, b) => b.date.localeCompare(a.date));
    const groups: Array<{ date: string; label: string; items: ApiTransaction[] }> =
      [];
    for (const tx of sorted) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({
          date: tx.date,
          label: formatDayHeading(tx.date, today),
          items: [tx],
        });
      }
    }
    return groups;
  }, [visibleTxs, today]);

  const statusBarStyle = theme.dark ? "light-content" : "dark-content";

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.paper).catch(() => {});
    NavigationBar.setStyle(theme.dark ? "light" : "dark");
  }, [theme.paper, theme.dark]);

  const splashOverlay = showSplash ? (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: "#0E1012",
          alignItems: "center",
          justifyContent: "center",
          opacity: splashOpacity,
          zIndex: 999,
          elevation: 999,
        },
      ]}
    >
      <Image
        source={require("./assets/splash-icon.png")}
        style={{ width: 112, height: 112, resizeMode: "contain" }}
      />
      <Text
        style={{
          color: "#FFFFFF",
          fontSize: 28,
          fontWeight: "700",
          letterSpacing: -0.5,
          marginTop: 14,
        }}
      >
        #TheCash
      </Text>
    </Animated.View>
  ) : null;

  if (authed === null) {
    return (
      <View style={[styles.screen, { backgroundColor: "#0E1012" }]}>
        {splashOverlay}
      </View>
    );
  }

  if (!authed) {
    return (
      <View
        style={[
          styles.screen,
          {
            backgroundColor: theme.paper,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <StatusBar barStyle={statusBarStyle} />
        <View style={styles.authWrap}>
          <Text style={[styles.logo, { color: theme.ink }]}>#TheCash</Text>
          <Text style={[styles.heading, { color: theme.ink, marginTop: 28 }]}>
            {authMode === "signup" ? "Create account" : "Sign in"}
          </Text>
          <Text style={{ color: theme.muted, marginTop: 4, marginBottom: 20 }}>
            {authMode === "signup"
              ? "Start tracking your Sri Lankan LKR wallet."
              : "Connect to your Sri Lankan LKR wallet."}
          </Text>

          {authMode === "signup" && (
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              placeholder="Full name"
              placeholderTextColor={theme.muted}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.line,
                  color: theme.ink,
                  marginBottom: 12,
                },
              ]}
            />
          )}

          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email"
            placeholderTextColor={theme.muted}
            style={[
              styles.input,
              {
                backgroundColor: theme.surface,
                borderColor: theme.line,
                color: theme.ink,
              },
            ]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder={
              authMode === "signup" ? "Password (min 8 chars)" : "Password"
            }
            placeholderTextColor={theme.muted}
            style={[
              styles.input,
              {
                backgroundColor: theme.surface,
                borderColor: theme.line,
                color: theme.ink,
                marginTop: 12,
              },
            ]}
          />

          {authError && (
            <Text style={{ color: theme.over, marginTop: 10, fontSize: 13 }}>
              {authError}
            </Text>
          )}

          <Pressable
            onPress={handleAuthSubmit}
            disabled={authBusy}
            style={[styles.primaryBtn, { backgroundColor: theme.ink, marginTop: 20 }]}
          >
            <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
              {authBusy
                ? authMode === "signup"
                  ? "Creating account..."
                  : "Signing in..."
                : authMode === "signup"
                  ? "Create account"
                  : "Sign in"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setAuthError(null);
              setAuthMode((m) => (m === "signin" ? "signup" : "signin"));
            }}
            style={{ marginTop: 18, alignItems: "center", paddingVertical: 6 }}
          >
            <Text style={{ color: theme.muted, fontSize: 14 }}>
              {authMode === "signin" ? (
                <>
                  Don&apos;t have an account?{" "}
                  <Text style={{ color: theme.ink, fontWeight: "600" }}>
                    Sign up
                  </Text>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <Text style={{ color: theme.ink, fontWeight: "600" }}>
                    Sign in
                  </Text>
                </>
              )}
            </Text>
          </Pressable>
        </View>
        {splashOverlay}
      </View>
    );
  }

  const budgetPct =
    totalBudgetLimitMinor > 0
      ? Math.min(100, (summary.expenseMinor / totalBudgetLimitMinor) * 100)
      : 0;

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.paper, paddingTop: insets.top },
      ]}
    >
      <StatusBar barStyle={statusBarStyle} />
      {isOffline && (
        <View
          style={{
            backgroundColor: theme.over,
            paddingVertical: 6,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600" }}>
            Offline — showing last loaded data
          </Text>
        </View>
      )}

      {/* Top Bar with Month Switcher */}
      <View style={styles.topBar}>
        <Text style={[styles.logo, { color: theme.ink }]}>#TheCash</Text>

        <View style={styles.monthSwitcher}>
          <Pressable
            onPress={() => {
              setMonth((m) => shiftMonthKey(m, -1));
              setSelectedDailyDate(null);
            }}
            hitSlop={10}
            style={styles.monthArrow}
            accessibilityLabel="Previous month"
          >
            <Text style={{ color: theme.muted, fontSize: 20, fontWeight: "600" }}>
              ‹
            </Text>
          </Pressable>
          <Text style={{ color: theme.muted, fontSize: 15, fontWeight: "500" }}>
            {formatMonthHeading(month)}
          </Text>
          <Pressable
            onPress={() => {
              setMonth((m) => shiftMonthKey(m, 1));
              setSelectedDailyDate(null);
            }}
            hitSlop={10}
            style={styles.monthArrow}
            accessibilityLabel="Next month"
          >
            <Text style={{ color: theme.muted, fontSize: 20, fontWeight: "600" }}>
              ›
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 145 + insets.bottom },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={handlePullToRefresh}
            tintColor={theme.ink}
          />
        }
      >
        {tab === "home" && (
          <>
            <View style={{ marginTop: 20 }}>
              <Text style={{ color: theme.muted, fontSize: 14 }}>Rs</Text>
              <Text style={[styles.heroNum, { color: theme.ink }]}>
                {totalBalanceMinor < 0 ? "−" : ""}
                {formatMinorLK(totalBalanceMinor)}
              </Text>
            </View>

            <View style={styles.flowRow}>
              <Text style={{ color: theme.income, fontWeight: "500", fontSize: 15 }}>
                +{formatMinorLK(summary.incomeMinor)} in
              </Text>
              <Text style={{ color: theme.ink, fontWeight: "500", fontSize: 15 }}>
                −{formatMinorLK(summary.expenseMinor)} out
              </Text>
            </View>

            <View style={{ marginTop: 24 }}>
              <Text style={{ color: theme.muted, fontSize: 15 }}>
                <Text style={{ color: theme.ink, fontWeight: "600" }}>
                  Rs {formatMinorLK(summary.expenseMinor)}
                </Text>{" "}
                of {formatMinorLK(totalBudgetLimitMinor)} budget used this month
              </Text>
              <View style={[styles.rulerTrack, { borderBottomColor: theme.ink }]}>
                <View
                  style={[
                    styles.rulerFill,
                    {
                      width: `${budgetPct}%`,
                      backgroundColor:
                        totalBudgetLimitMinor > 0 &&
                        summary.expenseMinor > totalBudgetLimitMinor
                          ? theme.over
                          : theme.ink,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={{ marginTop: 24 }}>
              {[...accounts].reverse().map((acc, idx) => {
                const isSelected = selectedAccountId === acc.id;
                const isDimmed = Boolean(selectedAccountId && !isSelected);
                return (
                  <View
                    key={acc.id}
                    style={[
                      idx > 0 && { marginTop: -cardStackOverlap },
                      isSelected && {
                        zIndex: 30,
                        elevation: 14,
                        transform: [{ scale: 1.025 }, { translateY: -6 }],
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 10 },
                        shadowOpacity: 0.35,
                        shadowRadius: 16,
                      },
                      !isSelected && { zIndex: idx + 1 },
                      isDimmed && { opacity: 0.62, transform: [{ scale: 0.985 }] },
                    ]}
                  >
                    <BanknoteCard
                      account={acc}
                      onPress={() => {
                        LayoutAnimation.configureNext({
                          duration: 300,
                          update: {
                            type: LayoutAnimation.Types.spring,
                            springDamping: 0.78,
                          },
                        });
                        setSelectedAccountId((prev) =>
                          prev === acc.id ? null : acc.id
                        );
                      }}
                    />
                  </View>
                );
              })}
            </View>

            <View style={styles.sectionHead}>
              <Text style={[styles.heading, { color: theme.ink }]}>Activity</Text>
              {selectedAccountId && (
                <Pressable
                  onPress={() => setSelectedAccountId(null)}
                  style={[styles.filterPill, { borderColor: theme.ink }]}
                >
                  <Text style={{ color: theme.ink, fontSize: 12 }}>
                    {accountMap.get(selectedAccountId)?.name} ✕
                  </Text>
                </Pressable>
              )}
            </View>

            {groupedByDay.length === 0 ? (
              <Text style={{ color: theme.muted, marginTop: 12 }}>
                No transactions for {formatMonthHeading(month)}. Tap + to record one.
              </Text>
            ) : (
              groupedByDay.map((group) => (
                <View key={group.date} style={{ marginTop: 18 }}>
                  <View
                    style={[
                      styles.dayHeader,
                      { borderBottomColor: theme.line },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.muted,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {group.label}
                    </Text>
                    <Text
                      style={{
                        color: theme.muted,
                        fontSize: 12,
                        opacity: 0.75,
                      }}
                    >
                      {group.date}
                    </Text>
                  </View>

                  <View style={{ marginTop: 4 }}>
                    {group.items.map((tx) => {
                      const src = accountMap.get(tx.accountId);
                      const dst = tx.toAccountId
                        ? accountMap.get(tx.toAccountId)
                        : undefined;
                      const cat = tx.categoryId
                        ? categoryMap.get(tx.categoryId)
                        : undefined;
                      const title =
                        tx.note?.trim() ||
                        tx.payee?.trim() ||
                        (tx.type === "transfer"
                          ? "Transfer"
                          : cat?.name ?? "Transaction");
                      const subline =
                        tx.type === "transfer"
                          ? `${src?.name ?? "Account"} to ${dst?.name ?? "Account"}`
                          : [cat?.name, src?.name].filter(Boolean).join(", ");
                      const amtColor =
                        tx.type === "income"
                          ? theme.income
                          : tx.type === "transfer"
                            ? theme.transfer
                            : theme.ink;
                      const amtStr =
                        tx.type === "income"
                          ? `+${formatMinorLK(tx.amountMinor)}`
                          : tx.type === "expense"
                            ? `−${formatMinorLK(tx.amountMinor)}`
                            : formatMinorLK(tx.amountMinor);

                      return (
                        <Pressable
                          key={tx.id}
                          onPress={() => openEditModal(tx)}
                          style={({ pressed }) => [
                            styles.txRow,
                            pressed && { opacity: 0.65 },
                          ]}
                        >
                          <View
                            style={[
                              styles.stripe,
                              { backgroundColor: src?.colors[0] ?? "#3E5BD8" },
                            ]}
                          />
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                color: theme.ink,
                                fontWeight: "500",
                                fontSize: 15,
                              }}
                            >
                              {title}
                            </Text>
                            <Text style={{ color: theme.muted, fontSize: 13 }}>
                              {subline}
                            </Text>
                          </View>
                          <Text
                            style={{
                              color: amtColor,
                              fontSize: 17,
                              fontWeight: "600",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {amtStr}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {tab === "dashboard" && (() => {
          const expenseCategories = categories.filter((c) => c.type === "expense");
          const categoryColorMap = buildCategoryColorMap(expenseCategories);

          const breakdown = expenseCategories
            .map((cat) => {
              const spent = monthTxs
                .filter((t) => t.type === "expense" && t.categoryId === cat.id)
                .reduce((s, t) => s + t.amountMinor, 0);
              return {
                id: cat.id,
                name: cat.name,
                spent,
                color: categoryColorMap.get(cat.id) ?? "#F97316",
              };
            })
            .filter((item) => item.spent > 0)
            .sort((a, b) => b.spent - a.spent);

          const totalSpentMinor = breakdown.reduce((s, i) => s + i.spent, 0);
          const selectedItem =
            breakdown.find((item) => item.id === selectedChartCatId) ?? null;
          const { points: dailyPoints, maxMinor } =
            buildDailySpendingSeries(monthTxs);
          const selectedPoint =
            dailyPoints.find((point) => point.date === selectedDailyDate) ?? null;
          const stepPx = 54;
          const chartPadX = 24;
          const minChartW = Math.max(240, screenWidth - 76);
          const chartW = Math.max(
            minChartW,
            chartPadX * 2 + Math.max(dailyPoints.length - 1, 1) * stepPx
          );
          const chartH = 156;
          const padTop = 18;
          const padBottom = 30;
          const usableW = chartW - chartPadX * 2;
          const usableH = chartH - padTop - padBottom;
          const getX = (index: number) =>
            dailyPoints.length > 1
              ? chartPadX + (index / (dailyPoints.length - 1)) * usableW
              : chartW / 2;
          const getY = (value: number) =>
            padTop + usableH - (value / maxMinor) * usableH;
          const polylineStr = dailyPoints
            .map(
              (point, index) =>
                `${getX(index).toFixed(1)},${getY(point.spentMinor).toFixed(1)}`
            )
            .join(" ");

          // Doughnut wedge geometry (4px outer margin prevents clipping when a slice expands)
          const size = 200;
          const center = size / 2;
          const baseOuterR = center - 5;
          const innerR = baseOuterR - 26;
          const gapDeg = breakdown.length > 1 ? 1.8 : 0;
          const categorySlices = breakdown.map((item, index) => {
            const cumulativeDeg = breakdown
              .slice(0, index)
              .reduce(
                (sum, previous) =>
                  sum + (previous.spent / totalSpentMinor) * 360,
                0
              );
            const sweepDeg = (item.spent / totalSpentMinor) * 360;
            return {
              item,
              startDeg: cumulativeDeg + gapDeg / 2,
              endDeg:
                cumulativeDeg +
                Math.max(sweepDeg - gapDeg / 2, gapDeg / 2 + 1.5),
            };
          });

          return (
            <View style={{ marginTop: 20, gap: 20 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.heading, { color: theme.ink }]}>
                  Dashboard · {formatMonthHeading(month)}
                </Text>
              </View>

              {/* Interactive Category Spending Doughnut Chart */}
              <View
                style={[
                  styles.cardBox,
                  { backgroundColor: theme.surface, borderColor: theme.line },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={{
                      color: theme.ink,
                      fontSize: 15,
                      fontWeight: "600",
                    }}
                  >
                    Category Spending
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 11 }}>
                    {selectedItem ? "Tap slice to reset" : "Tap slice for details"}
                  </Text>
                </View>

                {breakdown.length === 0 ? (
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 10 }}>
                    No expenses recorded for {formatMonthHeading(month)} yet.
                  </Text>
                ) : (
                  <>
                    <View
                      style={{
                        alignItems: "center",
                        justifyContent: "center",
                        marginTop: 16,
                        marginBottom: 8,
                      }}
                    >
                      <View
                        style={{
                          width: size,
                          height: size,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                      
                      <Svg width={size} height={size}>
                       <Circle
                         cx={center}
                         cy={center}
                         r={(baseOuterR + innerR) / 2}
                         stroke={theme.line}
                         strokeWidth={baseOuterR - innerR}
                         fill="transparent"
                       />
                       {categorySlices.map(({ item, startDeg, endDeg }) => {

                         const isSelected = selectedChartCatId === item.id;
                         const isDimmed =
                           Boolean(selectedChartCatId) && !isSelected;
                         const outerR = isSelected ? baseOuterR + 4 : baseOuterR;

                         return (
                           <Path
                             key={item.id}
                             d={createDoughnutSlicePath(
                               center,
                               center,
                               innerR,
                               outerR,
                               startDeg,
                               endDeg
                             )}
                             fill={item.color}
                             fillOpacity={isDimmed ? 0.3 : 1}
                             onPress={() =>
                               setSelectedChartCatId((prev) =>
                                 prev === item.id ? null : item.id
                               )
                             }
                           />
                         );
                       })}
                     </Svg>
                          

                        {/* Center Selected Category or Total Label */}
                        <Pressable
                          onPress={() => setSelectedChartCatId(null)}
                          style={{
                            position: "absolute",
                            alignItems: "center",
                            paddingHorizontal: 16,
                            maxWidth: innerR * 2 - 12,
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              color: selectedItem
                                ? selectedItem.color
                                : theme.muted,
                              fontSize: 11,
                              fontWeight: selectedItem ? "700" : "500",
                            }}
                          >
                            {selectedItem ? selectedItem.name : "Total Spent"}
                          </Text>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            style={{
                              color: theme.ink,
                              fontSize: 16,
                              fontWeight: "700",
                              fontVariant: ["tabular-nums"],
                              marginTop: 2,
                            }}
                          >
                            Rs{" "}
                            {formatMinorLK(
                              selectedItem ? selectedItem.spent : totalSpentMinor
                            )}
                          </Text>
                          {selectedItem && totalSpentMinor > 0 && (
                            <Text
                              style={{
                                color: theme.muted,
                                fontSize: 11,
                                marginTop: 1,
                              }}
                            >
                              {Math.round(
                                (selectedItem.spent / totalSpentMinor) * 100
                              )}
                              % of total
                            </Text>
                          )}
                        </Pressable>
                      </View>
                    </View>

                    {/* Interactive Color-coded Category Legend */}
                    <View style={{ marginTop: 12, gap: 6 }}>
                      {breakdown.map((item) => {
                        const sharePct =
                          totalSpentMinor > 0
                            ? Math.round((item.spent / totalSpentMinor) * 100)
                            : 0;
                        const isSelected = selectedChartCatId === item.id;
                        return (
                          <Pressable
                            key={item.id}
                            onPress={() =>
                              setSelectedChartCatId((prev) =>
                                prev === item.id ? null : item.id
                              )
                            }
                            style={[
                              {
                                flexDirection: "row",
                                justifyContent: "space-between",
                                alignItems: "center",
                                paddingVertical: 6,
                                paddingHorizontal: 8,
                                borderRadius: 10,
                              },
                              isSelected && { backgroundColor: theme.paper },
                            ]}
                          >
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 8,
                                flex: 1,
                              }}
                            >
                              <View
                                style={{
                                  width: 11,
                                  height: 11,
                                  borderRadius: 6,
                                  backgroundColor: item.color,
                                }}
                              />
                              <Text
                                style={{
                                  color: theme.ink,
                                  fontSize: 13,
                                  fontWeight: isSelected ? "700" : "500",
                                }}
                              >
                                {item.name}
                              </Text>
                            </View>
                            <Text
                              style={{
                                color: theme.ink,
                                fontSize: 13,
                                fontWeight: "600",
                                fontVariant: ["tabular-nums"],
                              }}
                            >
                              Rs {formatMinorLK(item.spent)}{" "}
                              <Text style={{ color: theme.muted, fontWeight: "400" }}>
                                · {sharePct}%
                              </Text>
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}
              </View>

              <View
                style={[
                  styles.cardBox,
                  { backgroundColor: theme.surface, borderColor: theme.line },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View>
                    <Text
                      style={{ color: theme.ink, fontSize: 15, fontWeight: "600" }}
                    >
                      Daily Spending
                    </Text>
                    <Text
                      style={{ color: theme.muted, fontSize: 11, marginTop: 2 }}
                    >
                      {selectedPoint
                        ? `${selectedPoint.label}: Rs ${formatMinorLK(selectedPoint.spentMinor)}`
                        : "Tap any point to inspect"}
                    </Text>
                  </View>
                  <Text style={{ color: theme.muted, fontSize: 11 }}>
                    Peak: Rs {formatMinorLK(maxMinor)}
                  </Text>
                </View>

                {dailyPoints.length === 0 ? (
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 12 }}>
                    No expenses recorded for {formatMonthHeading(month)} yet.
                  </Text>
                ) : (
                  <ScrollView
                    ref={dailyScrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginTop: 12 }}
                    onContentSizeChange={() => {
                      dailyScrollRef.current?.scrollToEnd({ animated: false });
                    }}
                  >
                    <View style={{ width: chartW }}>
                      <Svg width={chartW} height={chartH}>
                        <Line
                          x1={chartPadX}
                          y1={padTop + usableH}
                          x2={chartW - chartPadX}
                          y2={padTop + usableH}
                          stroke={theme.line}
                          strokeWidth={1}
                        />
                        {selectedPoint &&
                          (() => {
                            const index = dailyPoints.findIndex(
                              (point) => point.date === selectedPoint.date
                            );
                            const x = getX(index);
                            return (
                              <Line
                                x1={x}
                                y1={padTop}
                                x2={x}
                                y2={padTop + usableH}
                                stroke={theme.ink}
                                strokeOpacity={0.35}
                                strokeDasharray="4,4"
                                strokeWidth={1}
                              />
                            );
                          })()}
                        {dailyPoints.length > 1 && (
                          <Polyline
                            points={polylineStr}
                            fill="none"
                            stroke={theme.ink}
                            strokeWidth={2.5}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        )}
                        {dailyPoints.map((point, index) => {
                          const x = getX(index);
                          const y = getY(point.spentMinor);
                          const isSelected = selectedDailyDate === point.date;
                          return (
                            <React.Fragment key={point.date}>
                              <Circle
                                cx={x}
                                cy={y}
                                r={isSelected ? 6 : 3.5}
                                fill={isSelected ? "#F97316" : theme.ink}
                                stroke={theme.surface}
                                strokeWidth={isSelected ? 2 : 0}
                              />
                              <Circle
                                cx={x}
                                cy={y}
                                r={18}
                                fill="transparent"
                                onPress={() =>
                                  setSelectedDailyDate((previous) =>
                                    previous === point.date ? null : point.date
                                  )
                                }
                              />
                            </React.Fragment>
                          );
                        })}
                      </Svg>

                      <View style={{ height: 18, position: "relative" }}>
                        {dailyPoints.map((point, index) => (
                          <Text
                            key={point.date}
                            style={{
                              position: "absolute",
                              left: getX(index) - 22,
                              width: 44,
                              textAlign: "center",
                              color:
                                selectedDailyDate === point.date
                                  ? theme.ink
                                  : theme.muted,
                              fontSize: 10,
                              fontWeight:
                                selectedDailyDate === point.date ? "700" : "400",
                            }}
                          >
                            {point.label}
                          </Text>
                        ))}
                      </View>
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          );
        })()}

        {tab === "budgets" && (() => {
          const expenseCategories = categories.filter((c) => c.type === "expense");
          const categoryColorMap = buildCategoryColorMap(expenseCategories);

          return (
            <View style={{ marginTop: 20, gap: 14 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.heading, { color: theme.ink }]}>
                  Budgets · {formatMonthHeading(month)}
                </Text>
                <Text style={{ color: theme.muted, fontSize: 12 }}>Tap to edit</Text>
              </View>
              {expenseCategories.map((cat) => {
                const existing = budgets.find((b) => b.categoryId === cat.id);
                const limitMinor = existing?.limitMinor ?? 0;
                const usedMinor = monthTxs
                  .filter((tx) => tx.type === "expense" && tx.categoryId === cat.id)
                  .reduce((sum, tx) => sum + tx.amountMinor, 0);
                const isOver = limitMinor > 0 && usedMinor > limitMinor;
                const pct =
                  limitMinor > 0
                    ? Math.min(100, (usedMinor / limitMinor) * 100)
                    : 0;

                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => openBudgetModal(cat.id, cat.name, existing)}
                    style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                  >
                    <View style={styles.budgetRowTop}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          flex: 1,
                          paddingRight: 8,
                        }}
                      >
                        <View
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor:
                              categoryColorMap.get(cat.id) ?? "#F97316",
                          }}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: theme.ink,
                            fontWeight: "500",
                            fontSize: 15,
                            flexShrink: 1,
                          }}
                        >
                          {cat.name}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: isOver ? theme.over : theme.muted,
                          fontSize: 14,
                          fontWeight: isOver ? "600" : "400",
                        }}
                      >
                        {isOver
                          ? `Rs ${formatMinorLK(usedMinor - limitMinor)} over`
                          : limitMinor > 0
                            ? `Rs ${formatMinorLK(usedMinor)} of ${formatMinorLK(limitMinor)}`
                            : usedMinor > 0
                              ? `Rs ${formatMinorLK(usedMinor)} spent · Set limit`
                              : "Set limit"}
                      </Text>
                    </View>
                    <View
                      style={[styles.rulerTrack, { borderBottomColor: theme.ink }]}
                    >
                      <View
                        style={[
                          styles.rulerFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: isOver ? theme.over : theme.ink,
                          },
                        ]}
                      />
                    </View>
                  </Pressable>
                );
              })}
              <RecurringBillsCard
                accounts={accounts}
                categories={categories}
                todayStr={today}
                refreshTrigger={budgetSectionsRefresh}
                onTransactionsChanged={loadAll}
              />
              <SavingsGoalsCard
                accounts={accounts}
                refreshTrigger={budgetSectionsRefresh}
              />
              <DebtsCard
                accounts={accounts}
                refreshTrigger={budgetSectionsRefresh}
                onTransactionsChanged={loadAll}
              />
            </View>
          );
        })()}

        {tab === "accounts" && (
          <View style={{ marginTop: 20, gap: 14 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.heading, { color: theme.ink }]}>Accounts</Text>
              <Pressable
                onPress={openCreateAccountModal}
                style={[styles.filterPill, { borderColor: theme.line }]}
              >
                <Text
                  style={{ color: theme.ink, fontSize: 13, fontWeight: "500" }}
                >
                  + New account
                </Text>
              </Pressable>
            </View>

            {accounts.map((acc) => (
              <BanknoteCard
                key={acc.id}
                account={acc}
                onPress={() => openEditAccountModal(acc)}
              />
            ))}
          </View>
        )}

        {tab === "settings" && (
          <View style={{ marginTop: 20, gap: 18 }}>
            <Text style={[styles.heading, { color: theme.ink }]}>Settings</Text>

            <View
              style={[
                styles.cardBox,
                { backgroundColor: theme.surface, borderColor: theme.line },
              ]}
            >
              <Text
                style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}
              >
                Profile
              </Text>
              <Text
                style={{
                  color: theme.ink,
                  fontSize: 18,
                  fontWeight: "600",
                  marginTop: 6,
                }}
              >
                {user?.name ?? "User"}
              </Text>
              <Text style={{ color: theme.muted, fontSize: 14, marginTop: 2 }}>
                {user?.email ?? ""}
              </Text>
            </View>

            <View
              style={[
                styles.cardBox,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.line,
                  gap: 14,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={{ color: theme.ink, fontSize: 15 }}>Currency</Text>
                <Text style={{ color: theme.muted, fontSize: 14 }}>
                  Sri Lankan Rupee (LKR)
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              <View>
                <Text style={{ color: theme.ink, fontSize: 15 }}>
                  Data export
                </Text>
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  <Pressable
                    disabled={exportBusy}
                    onPress={() => exportData("csv")}
                    style={[
                      styles.rowBetween,
                      {
                        flex: 1,
                        borderWidth: 1,
                        borderColor: theme.line,
                        borderRadius: 12,
                        padding: 12,
                        opacity: exportBusy ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.muted, fontSize: 13 }}>
                      Export CSV
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={exportBusy}
                    onPress={() => exportData("json")}
                    style={[
                      styles.rowBetween,
                      {
                        flex: 1,
                        borderWidth: 1,
                        borderColor: theme.line,
                        borderRadius: 12,
                        padding: 12,
                        opacity: exportBusy ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.muted, fontSize: 13 }}>
                      Export Backup (JSON)
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              <Pressable
                onPress={() => setThemeMenuOpen(true)}
                style={styles.rowBetween}
              >
                <Text style={{ color: theme.ink, fontSize: 15 }}>Appearance</Text>
                <Text
                  style={{
                    color: theme.muted,
                    fontSize: 14,
                    fontWeight: "500",
                  }}
                >
                  {THEME_LABELS[themePref]} ▾
                </Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              <View style={styles.rowBetween}>
                <Text style={{ color: theme.ink, fontSize: 15 }}>Accounts</Text>
                <Text style={{ color: theme.muted, fontSize: 14 }}>
                  {accounts.length} active
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              <Pressable
                onPress={() => {
                  setCatError(null);
                  setEditingCatId(null);
                  setNewCatName("");
                  setCatManagerOpen(true);
                }}
                style={styles.rowBetween}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={{ color: theme.ink, fontSize: 15 }}>
                    Manage Categories
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>
                    Add, rename, or remove expense & income categories
                  </Text>
                </View>
                <Text
                  style={{
                    color: theme.ink,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {categories.length} total ›
                </Text>
              </Pressable>
              <View style={[styles.divider, { backgroundColor: theme.line }]} />
              <Pressable
                onPress={() => {
                  setFeedbackType("Bug");
                  setFeedbackMessage("");
                  setFeedbackError(null);
                  setFeedbackOpen(true);
                }}
                style={styles.rowBetween}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={{ color: theme.ink, fontSize: 15 }}>
                    Report / Suggest Features
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>
                    Share complaints, bugs, or ideas for #TheCash
                  </Text>
                </View>
                <Text style={{ color: theme.ink, fontSize: 13, fontWeight: "600" }}>
                  Send ›
                </Text>
              </Pressable>
              {Platform.OS === "android" && (
                <>
                  <View style={[styles.divider, { backgroundColor: theme.line }]} />
                  <Pressable
                    onPress={async () => {
                      const result = await requestBankSmsPermissions();
                      if (result === "unavailable") {
                        Alert.alert(
                          "Requires Standalone APK",
                          "Auto Bank SMS Alerts uses a native Android notification listener that is only available in your installed EAS APK build (not Expo Go)."
                        );
                        return;
                      }
                      const ok = await getBankSmsPermissionStatus();
                      setSmsListenerActive(ok);
                    }}
                    style={styles.rowBetween}
                  >
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={{ color: theme.ink, fontSize: 15 }}>
                        Auto Bank SMS Alerts
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>
                        Reads SMS notifications only to pre-fill bank alerts
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: smsListenerActive ? theme.income : theme.ink,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      {smsListenerActive ? "Enabled" : "Enable ›"}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>

            <Modal
              visible={themeMenuOpen}
              animationType="fade"
              transparent
              statusBarTranslucent
              onRequestClose={() => setThemeMenuOpen(false)}
            >
              <View
                style={{
                  flex: 1,
                  backgroundColor: "rgba(0,0,0,0.55)",
                  justifyContent: "center",
                  paddingHorizontal: 24,
                }}
              >
                <Pressable
                  onPress={() => setThemeMenuOpen(false)}
                  style={StyleSheet.absoluteFill}
                />
                <View
                  style={[
                    styles.cardBox,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.line,
                      gap: 6,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.heading,
                      { color: theme.ink, marginBottom: 6 },
                    ]}
                  >
                    Appearance
                  </Text>
                  {(["system", "light", "dark"] as const).map((key) => {
                    const selected = themePref === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          setThemePref(key);
                          setThemeMenuOpen(false);
                        }}
                        style={[
                          styles.rowBetween,
                          {
                            paddingVertical: 12,
                            paddingHorizontal: 12,
                            borderRadius: 12,
                            backgroundColor: selected
                              ? theme.paper
                              : "transparent",
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: theme.ink,
                            fontSize: 15,
                            fontWeight: selected ? "600" : "400",
                          }}
                        >
                          {THEME_LABELS[key]}
                        </Text>
                        {selected && (
                          <Text style={{ color: theme.ink, fontSize: 15 }}>
                            ✓
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Modal>

            <Pressable
              onPress={async () => {
                await signOutMobile();
                setUser(null);
                setAuthed(false);
              }}
              style={[
                styles.primaryBtn,
                { borderWidth: 1, borderColor: theme.over, marginTop: 8 },
              ]}
            >
              <Text style={{ color: theme.over, fontSize: 15, fontWeight: "600" }}>
                Log out
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* WhatsApp-style Floating Circle FAB */}
      <Pressable
        onPress={openAddModal}
        accessibilityLabel="Add transaction"
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: theme.ink,
            bottom: insets.bottom + 72,
          },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Text
          style={{
            color: theme.paper,
            fontSize: 28,
            fontWeight: "500",
            lineHeight: 30,
          }}
        >
          +
        </Text>
      </Pressable>

      {/* Instagram-style Icon Bottom Tab Bar */}
      <View
        style={[
          styles.bottomDock,
          {
            backgroundColor: theme.paper,
            borderTopColor: theme.line,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        {(
          [
            {
              key: "home",
              label: "Home",
              family: "mci",
              activeIcon: "home-variant",
              inactiveIcon: "home-variant-outline",
            },
            {
              key: "dashboard",
              label: "Dashboard",
              family: "ion",
              activeIcon: "pie-chart",
              inactiveIcon: "pie-chart-outline",
            },
            {
              key: "budgets",
              label: "Budgets",
              family: "ion",
              activeIcon: "flag",
              inactiveIcon: "flag-outline",
            },
            {
              key: "accounts",
              label: "Accounts",
              family: "ion",
              activeIcon: "wallet",
              inactiveIcon: "wallet-outline",
            },
            {
              key: "settings",
              label: "Settings",
              family: "ion",
              activeIcon: "person-circle",
              inactiveIcon: "person-circle-outline",
            },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              accessibilityLabel={item.label}
              style={({ pressed }) => [
                styles.dockItem,
                pressed && { opacity: 0.6 },
              ]}
            >
              {item.family === "mci" ? (
                <MaterialCommunityIcons
                  name={active ? item.activeIcon : item.inactiveIcon}
                  size={24}
                  color={active ? theme.ink : theme.muted}
                />
              ) : (
                <Ionicons
                  name={active ? item.activeIcon : item.inactiveIcon}
                  size={24}
                  color={active ? theme.ink : theme.muted}
                />
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Add Transaction Modal */}
      <Modal
        visible={addOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setAddOpen(false)}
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
                <View style={styles.navTabs}>
                  {(["expense", "income", "transfer"] as const).map((t) => {
                    const active = txType === t;
                    const label =
                      t === "expense"
                        ? "Expense"
                        : t === "income"
                          ? "Income"
                          : "Transfer";
                    return (
                      <Pressable
                        key={t}
                        onPress={() => {
                          setTxType(t);
                          if (t !== "transfer") {
                            setCategoryId(
                              categories.find((c) => c.type === t)?.id ?? ""
                            );
                          }
                        }}
                        style={[
                          styles.navTab,
                          active && {
                            borderBottomColor: theme.ink,
                            borderBottomWidth: 2,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? theme.ink : theme.muted,
                            fontWeight: "600",
                          }}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => setShowSms((v) => !v)}
                  style={[styles.filterPill, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.muted, fontSize: 12 }}>
                    {showSms ? "Hide SMS" : "Paste SMS"}
                  </Text>
                </Pressable>
              </View>

              {showSms && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <TextInput
                    multiline
                    numberOfLines={2}
                    value={smsText}
                    onChangeText={setSmsText}
                    placeholder="Paste Sri Lankan bank SMS alert..."
                    placeholderTextColor={theme.muted}
                    style={[
                      styles.input,
                      { borderColor: theme.line, color: theme.ink, minHeight: 64 },
                    ]}
                  />
                  <Pressable
                    onPress={handleParseSms}
                    style={[
                      styles.addBtn,
                      { backgroundColor: theme.ink, alignSelf: "flex-end" },
                    ]}
                  >
                    <Text
                      style={{
                        color: theme.paper,
                        fontSize: 13,
                        fontWeight: "600",
                      }}
                    >
                      Fill from SMS
                    </Text>
                  </Pressable>
                </View>
              )}

              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  style={[styles.amountInput, { color: theme.ink }]}
                />
              </View>

              <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 6 }}>
                {txType === "expense"
                  ? "Pay from"
                  : txType === "income"
                    ? "Deposit to"
                    : "From"}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                  {accounts.map((acc) => {
                    const selected = acc.id === accountId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => setAccountId(acc.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: selected ? theme.ink : theme.line,
                            backgroundColor: selected ? theme.ink : "transparent",
                          },
                        ]}
                      >
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: acc.colors[0],
                          }}
                        />
                        <Text
                          style={{
                            color: selected ? theme.paper : theme.ink,
                            fontWeight: "500",
                          }}
                        >
                          {acc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {txType === "transfer" ? (
                <>
                  <Text
                    style={{
                      color: theme.muted,
                      fontSize: 13,
                      marginTop: 8,
                      marginBottom: 6,
                    }}
                  >
                    To
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                      {accounts.map((acc) => {
                        const selected = acc.id === toAccountId;
                        return (
                          <Pressable
                            key={acc.id}
                            onPress={() => setToAccountId(acc.id)}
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
                            <View
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 4,
                                backgroundColor: acc.colors[0],
                              }}
                            />
                            <Text
                              style={{
                                color: selected ? theme.paper : theme.ink,
                                fontWeight: "500",
                              }}
                            >
                              {acc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </>
              ) : (
                <>
                  <Text
                    style={{
                      color: theme.muted,
                      fontSize: 13,
                      marginTop: 8,
                      marginBottom: 6,
                    }}
                  >
                    Category
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                      {categories
                        .filter((c) => c.type === txType)
                        .map((cat) => {
                          const selected = cat.id === categoryId;
                          return (
                            <Pressable
                              key={cat.id}
                              onPress={() => setCategoryId(cat.id)}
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
                                style={{
                                  color: selected ? theme.paper : theme.ink,
                                  fontWeight: "500",
                                }}
                              >
                                {cat.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                    </View>
                  </ScrollView>
                </>
              )}

              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <DatePickerField
                  label="Transaction date"
                  value={txDate}
                  onChange={setTxDate}
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Keells, bus fare..."
                  placeholderTextColor={theme.muted}
                  style={[
                    styles.input,
                    { borderColor: theme.line, color: theme.ink, flex: 1.5 },
                  ]}
                />
              </View>

              {formError && (
                <Text style={{ color: theme.over, fontSize: 13, marginTop: 8 }}>
                  {formError}
                </Text>
              )}

              <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                <Pressable
                  onPress={() => setAddOpen(false)}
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
                  onPress={handleSaveTx}
                  disabled={saving}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                  ]}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
                    {saving
                      ? "Saving..."
                      : txType === "expense"
                        ? "Save expense"
                        : txType === "income"
                          ? "Save income"
                          : "Save transfer"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit / Delete Transaction Modal */}
      <Modal
        visible={Boolean(editingTx)}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setEditingTx(null)}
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
                <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                  {editingTx?.type === "expense"
                    ? "Edit expense"
                    : editingTx?.type === "income"
                      ? "Edit income"
                      : "Edit transfer"}
                </Text>
                <Pressable
                  onPress={() => setEditingTx(null)}
                  style={[styles.filterPill, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
                </Pressable>
              </View>

              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  value={editAmount}
                  onChangeText={setEditAmount}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={theme.muted}
                  style={[styles.amountInput, { color: theme.ink }]}
                />
              </View>

              <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 6 }}>
                {editingTx?.type === "expense"
                  ? "Pay from"
                  : editingTx?.type === "income"
                    ? "Deposit to"
                    : "From"}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                  {accounts.map((acc) => {
                    const selected = acc.id === editAccountId;
                    return (
                      <Pressable
                        key={acc.id}
                        onPress={() => setEditAccountId(acc.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: selected ? theme.ink : theme.line,
                            backgroundColor: selected ? theme.ink : "transparent",
                          },
                        ]}
                      >
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: acc.colors[0],
                          }}
                        />
                        <Text
                          style={{
                            color: selected ? theme.paper : theme.ink,
                            fontWeight: "500",
                          }}
                        >
                          {acc.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {editingTx?.type === "transfer" ? (
                <>
                  <Text
                    style={{
                      color: theme.muted,
                      fontSize: 13,
                      marginTop: 8,
                      marginBottom: 6,
                    }}
                  >
                    To
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                      {accounts.map((acc) => {
                        const selected = acc.id === editToAccountId;
                        return (
                          <Pressable
                            key={acc.id}
                            onPress={() => setEditToAccountId(acc.id)}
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
                            <View
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 4,
                                backgroundColor: acc.colors[0],
                              }}
                            />
                            <Text
                              style={{
                                color: selected ? theme.paper : theme.ink,
                                fontWeight: "500",
                              }}
                            >
                              {acc.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </>
              ) : (
                <>
                  <Text
                    style={{
                      color: theme.muted,
                      fontSize: 13,
                      marginTop: 8,
                      marginBottom: 6,
                    }}
                  >
                    Category
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                      {categories
                        .filter((c) => c.type === editingTx?.type)
                        .map((cat) => {
                          const selected = cat.id === editCategoryId;
                          return (
                            <Pressable
                              key={cat.id}
                              onPress={() => setEditCategoryId(cat.id)}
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
                                style={{
                                  color: selected ? theme.paper : theme.ink,
                                  fontWeight: "500",
                                }}
                              >
                                {cat.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                    </View>
                  </ScrollView>
                </>
              )}

              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <DatePickerField
                  label="Transaction date"
                  value={editDate}
                  onChange={setEditDate}
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <TextInput
                  value={editNote}
                  onChangeText={setEditNote}
                  placeholder="Note"
                  placeholderTextColor={theme.muted}
                  style={[
                    styles.input,
                    { borderColor: theme.line, color: theme.ink, flex: 1.5 },
                  ]}
                />
              </View>

              {editError && (
                <Text style={{ color: theme.over, fontSize: 13, marginTop: 8 }}>
                  {editError}
                </Text>
              )}

              <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                <Pressable
                  onPress={handleDeleteTx}
                  disabled={editBusy}
                  style={[
                    styles.primaryBtn,
                    { borderWidth: 1, borderColor: theme.over, flex: 1 },
                  ]}
                >
                  <Text style={{ color: theme.over, fontWeight: "600" }}>
                    Delete
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleUpdateTx}
                  disabled={editBusy}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                  ]}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
                    {editBusy ? "Saving..." : "Save changes"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Set / Clear Monthly Budget Modal */}
      <Modal
        visible={Boolean(budgetTarget)}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setBudgetTarget(null)}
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
              <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                {budgetTarget?.categoryName} budget · {formatMonthHeading(month)}
              </Text>
              <Pressable
                onPress={() => setBudgetTarget(null)}
                style={[styles.filterPill, { borderColor: theme.line }]}
              >
                <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
              </Pressable>
            </View>

            <View style={styles.amountRow}>
              <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetInput}
                keyboardType="decimal-pad"
                placeholder="0 (clears limit)"
                placeholderTextColor={theme.muted}
                style={[styles.amountInput, { color: theme.ink }]}
              />
            </View>

            {budgetError && (
              <Text style={{ color: theme.over, fontSize: 13, marginBottom: 8 }}>
                {budgetError}
              </Text>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              {budgetTarget?.budgetId && (
                <Pressable
                  onPress={() => {
                    setBudgetInput("0");
                    handleSaveBudget();
                  }}
                  disabled={budgetBusy}
                  style={[
                    styles.primaryBtn,
                    { borderWidth: 1, borderColor: theme.over, flex: 1 },
                  ]}
                >
                  <Text style={{ color: theme.over, fontWeight: "600" }}>
                    Clear
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={handleSaveBudget}
                disabled={budgetBusy}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: theme.ink, flex: 2 },
                ]}
              >
                <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
                  {budgetBusy ? "Saving..." : "Save budget"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create New Account Modal */}
      <Modal
        visible={createAccOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCreateAccOpen(false)}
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
                <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                  New account
                </Text>
                <Pressable
                  onPress={() => setCreateAccOpen(false)}
                  style={[styles.filterPill, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
                </Pressable>
              </View>

              <TextInput
                value={newAccName}
                onChangeText={setNewAccName}
                placeholder="Account name (e.g. BOC Savings)"
                placeholderTextColor={theme.muted}
                style={[
                  styles.input,
                  { borderColor: theme.line, color: theme.ink, marginTop: 16 },
                ]}
              />

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 12,
                  marginBottom: 6,
                }}
              >
                Type
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: "row", gap: 8, paddingBottom: 6 }}>
                  {ACCOUNT_TYPES.map((t) => {
                    const selected = t === newAccType;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setNewAccType(t)}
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
                            fontWeight: "500",
                          }}
                        >
                          {ACCOUNT_TYPE_LABELS[t] ?? t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 12,
                  marginBottom: 8,
                }}
              >
                Card color
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {BANKNOTE_COLOR_PRESETS.map((preset) => {
                  const selected = newAccColor === preset.key;
                  return (
                    <Pressable
                      key={preset.key}
                      onPress={() => setNewAccColor(preset.key)}
                      accessibilityLabel={preset.label}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: preset.from },
                        selected && {
                          borderWidth: 2.5,
                          borderColor: theme.ink,
                          transform: [{ scale: 1.12 }],
                        },
                      ]}
                    />
                  );
                })}
              </View>

              <View style={styles.amountRow}>
                <Text style={{ color: theme.muted, fontSize: 16 }}>Rs</Text>
                <TextInput
                  value={newAccOpening}
                  onChangeText={setNewAccOpening}
                  keyboardType="decimal-pad"
                  placeholder="Opening balance (0)"
                  placeholderTextColor={theme.muted}
                  style={[styles.amountInput, { fontSize: 32, color: theme.ink }]}
                />
              </View>

              {createAccError && (
                <Text style={{ color: theme.over, fontSize: 13, marginBottom: 8 }}>
                  {createAccError}
                </Text>
              )}

              <Pressable
                onPress={handleCreateAccount}
                disabled={createAccBusy}
                style={[styles.primaryBtn, { backgroundColor: theme.ink }]}
              >
                <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
                  {createAccBusy ? "Creating..." : "Save account"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit / Delete Account Modal */}
      <Modal
        visible={Boolean(editingAcc)}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setEditingAcc(null)}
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
                <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                  Edit account
                </Text>
                <Pressable
                  onPress={() => setEditingAcc(null)}
                  style={[styles.filterPill, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
                </Pressable>
              </View>

              <TextInput
                value={editAccName}
                onChangeText={setEditAccName}
                placeholder="Account name"
                placeholderTextColor={theme.muted}
                style={[
                  styles.input,
                  { borderColor: theme.line, color: theme.ink, marginTop: 16 },
                ]}
              />

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 12,
                  marginBottom: 4,
                }}
              >
                Opening balance (Rs)
              </Text>
              <TextInput
                value={editAccOpening}
                onChangeText={setEditAccOpening}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={theme.muted}
                style={[
                  styles.input,
                  { borderColor: theme.line, color: theme.ink },
                ]}
              />

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 12,
                  marginBottom: 8,
                }}
              >
                Card color
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                {BANKNOTE_COLOR_PRESETS.map((preset) => {
                  const selected = editAccColor === preset.key;
                  return (
                    <Pressable
                      key={preset.key}
                      onPress={() => setEditAccColor(preset.key)}
                      accessibilityLabel={preset.label}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: preset.from },
                        selected && {
                          borderWidth: 2.5,
                          borderColor: theme.ink,
                          transform: [{ scale: 1.12 }],
                        },
                      ]}
                    />
                  );
                })}
              </View>

              {editAccError && (
                <Text style={{ color: theme.over, fontSize: 13, marginTop: 8 }}>
                  {editAccError}
                </Text>
              )}

              <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
                <Pressable
                  onPress={handleDeleteAccount}
                  disabled={editAccBusy}
                  style={[
                    styles.primaryBtn,
                    { borderWidth: 1, borderColor: theme.over, flex: 1 },
                  ]}
                >
                  <Text style={{ color: theme.over, fontWeight: "600" }}>
                    Delete
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleUpdateAccount}
                  disabled={editAccBusy}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 2 },
                  ]}
                >
                  <Text style={[styles.primaryBtnText, { color: theme.paper }]}>
                    {editAccBusy ? "Saving..." : "Save changes"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Manage Categories Modal */}
      <Modal
        visible={catManagerOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCatManagerOpen(false)}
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
                maxHeight: "88%",
              },
            ]}
          >
            <View style={styles.sheetTop}>
              <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                Manage Categories
              </Text>
              <Pressable
                onPress={() => setCatManagerOpen(false)}
                style={[styles.filterPill, { borderColor: theme.line }]}
              >
                <Text style={{ color: theme.muted, fontSize: 12 }}>Done</Text>
              </Pressable>
            </View>

            {/* Expense / Income Tab Switcher */}
            <View style={[styles.navTabs, { marginTop: 12 }]}>
              {(["expense", "income"] as const).map((t) => {
                const active = catTabType === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setCatTabType(t);
                      setEditingCatId(null);
                      setCatError(null);
                    }}
                    style={[
                      styles.navTab,
                      active && {
                        borderBottomColor: theme.ink,
                        borderBottomWidth: 2,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.ink : theme.muted,
                        fontWeight: "600",
                      }}
                    >
                      {t === "expense" ? "Expense" : "Income"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Add New Category Row */}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
              <TextInput
                value={newCatName}
                onChangeText={setNewCatName}
                placeholder={`New ${catTabType} category...`}
                placeholderTextColor={theme.muted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.line,
                    color: theme.ink,
                    flex: 1,
                    paddingVertical: 10,
                  },
                ]}
              />
              <Pressable
                onPress={handleCreateCategory}
                disabled={catBusy}
                style={[
                  styles.addBtn,
                  { backgroundColor: theme.ink, justifyContent: "center" },
                ]}
              >
                <Text
                  style={{
                    color: theme.paper,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  Add
                </Text>
              </Pressable>
            </View>

            {catError && (
              <Text style={{ color: theme.over, fontSize: 13, marginTop: 8 }}>
                {catError}
              </Text>
            )}

            <ScrollView
              style={{ marginTop: 14 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {categories
                .filter((c) => c.type === catTabType)
                .map((cat) => {
                  const isEditing = editingCatId === cat.id;
                  return (
                    <View
                      key={cat.id}
                      style={{
                        paddingVertical: 10,
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: theme.line,
                      }}
                    >
                      {isEditing ? (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <TextInput
                            value={editCatName}
                            onChangeText={setEditCatName}
                            autoFocus
                            style={[
                              styles.input,
                              {
                                borderColor: theme.line,
                                color: theme.ink,
                                flex: 1,
                                paddingVertical: 8,
                              },
                            ]}
                          />
                          <Pressable
                            onPress={() => handleRenameCategory(cat.id)}
                            disabled={catBusy}
                            style={[
                              styles.addBtn,
                              {
                                backgroundColor: theme.ink,
                                paddingHorizontal: 14,
                                paddingVertical: 8,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: theme.paper,
                                fontSize: 12,
                                fontWeight: "600",
                              }}
                            >
                              Save
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setEditingCatId(null)}
                            style={{ paddingHorizontal: 6, paddingVertical: 8 }}
                          >
                            <Text style={{ color: theme.muted, fontSize: 12 }}>
                              Cancel
                            </Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={styles.rowBetween}>
                          <Text
                            style={{
                              color: theme.ink,
                              fontSize: 15,
                              fontWeight: "500",
                              flex: 1,
                            }}
                          >
                            {cat.name}
                          </Text>
                          <View style={{ flexDirection: "row", gap: 14 }}>
                            <Pressable
                              onPress={() => {
                                setEditingCatId(cat.id);
                                setEditCatName(cat.name);
                                setCatError(null);
                              }}
                            >
                              <Text
                                style={{
                                  color: theme.muted,
                                  fontSize: 13,
                                  fontWeight: "500",
                                }}
                              >
                                Rename
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => handleDeleteCategory(cat.id)}
                              disabled={catBusy}
                            >
                              <Text
                                style={{
                                  color: theme.over,
                                  fontSize: 13,
                                  fontWeight: "500",
                                }}
                              >
                                Delete
                              </Text>
                            </Pressable>
                          </View>

                        </View>
                      )}
                    </View>
                  );
                })}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={feedbackOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setFeedbackOpen(false)}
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
                maxHeight: "88%",
              },
            ]}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.sheetTop}>
                <Text style={[styles.heading, { color: theme.ink, fontSize: 17 }]}>
                  Report / Suggest Features
                </Text>
                <Pressable
                  onPress={() => setFeedbackOpen(false)}
                  style={[styles.filterPill, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
                </Pressable>
              </View>

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 18,
                  marginBottom: 8,
                }}
              >
                What would you like to share?
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(["Bug", "Feature Request", "Complaint"] as const).map((type) => {
                  const selected = feedbackType === type;
                  return (
                    <Pressable
                      key={type}
                      onPress={() => setFeedbackType(type)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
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
                          fontWeight: "500",
                        }}
                      >
                        {type}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text
                style={{
                  color: theme.muted,
                  fontSize: 13,
                  marginTop: 18,
                  marginBottom: 6,
                }}
              >
                Details
              </Text>
              <TextInput
                value={feedbackMessage}
                onChangeText={(value) => {
                  setFeedbackMessage(value);
                  setFeedbackError(null);
                }}
                multiline
                numberOfLines={5}
                placeholder="Tell us what happened or what you would like to see..."
                placeholderTextColor={theme.muted}
                textAlignVertical="top"
                style={[
                  styles.input,
                  {
                    borderColor: theme.line,
                    color: theme.ink,
                    minHeight: 128,
                  },
                ]}
              />
              {feedbackError && (
                <Text style={{ color: theme.over, fontSize: 13, marginTop: 8 }}>
                  {feedbackError}
                </Text>
              )}

              <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
                <Pressable
                  onPress={() => setFeedbackOpen(false)}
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
                  onPress={handleSendFeedback}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: theme.ink, flex: 1 },
                  ]}
                >
                  <Text style={{ color: theme.paper, fontWeight: "600" }}>
                    Send feedback
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {splashOverlay}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  authWrap: { flex: 1, justifyContent: "center", paddingHorizontal: 24 },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
  },
  monthSwitcher: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  monthArrow: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logo: { fontSize: 20, fontWeight: "700", letterSpacing: -0.3 },
  heading: { fontSize: 19, fontWeight: "600" },
  scrollContent: { paddingHorizontal: 20 },
  heroNum: {
    fontSize: 52,
    fontWeight: "600",
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  flowRow: { flexDirection: "row", gap: 22, marginTop: 12 },
  rulerTrack: {
    height: 12,
    borderBottomWidth: 1.5,
    marginTop: 8,
    justifyContent: "flex-end",
  },
  rulerFill: { height: 6, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 28,
  },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    paddingBottom: 6,
  },
  filterPill: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  stripe: { width: 4, height: 38, borderRadius: 4 },
  budgetRowTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  cardBox: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
  },
  divider: {
    height: 1,
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  bottomDock: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dockItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: 54,
  },
  navTabs: { flexDirection: "row", gap: 18 },
  navTab: { paddingVertical: 6 },
  addBtn: { borderRadius: 99, paddingHorizontal: 20, paddingVertical: 11 },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  primaryBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontSize: 15, fontWeight: "600" },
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
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginVertical: 14,
  },
  amountInput: {
    flex: 1,
    fontSize: 44,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
});