import * as Notifications from "expo-notifications";
import { AppRegistry, Platform } from "react-native";
import RNAndroidNotificationListener, {
  RNAndroidNotificationListenerHeadlessJsName,
} from "react-native-android-notification-listener";
import { API_URL, getToken } from "./api";
import { todayKey } from "./theme";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const ALLOWED_SMS_PACKAGES = new Set([
  "com.google.android.apps.messaging",
  "com.samsung.android.messaging",
  "com.android.mms",
  "com.oneplus.mms",
  "com.miui.sms",
]);

const BANK_SENDER_REGEX =
  /(combank|boc|sampath|hnb|ndb|ntb|nations|frimi|ezcash|seylan|dfcc|pan\s?asia|peoples)/i;

const TX_KEYWORD_REGEX =
  /(lkr|rs\.?|debited|credited|purchase|withdrawn|payment|transfer|paid|spent|received)/i;

let lastHash = "";
const recentAlerts = new Map<string, number>();
const DEDUPE_WINDOW_MS = 30_000;

function isDuplicateAlert(key: string): boolean {
  const now = Date.now();
  for (const [recentKey, timestamp] of recentAlerts.entries()) {
    if (now - timestamp > DEDUPE_WINDOW_MS) {
      recentAlerts.delete(recentKey);
    }
  }
  if (recentAlerts.has(key)) {
    return true;
  }
  recentAlerts.set(key, now);
  return false;
}

export type PrefillTxPayload = {
  type: "expense" | "income" | "transfer";
  amountMinor: number;
  payee: string | null;
  bank: string;
  suggestedAccountId: string | null;
  suggestedCategoryId: string | null;
};

async function handleIncomingNotification({
  notification,
}: {
  notification?: string;
}) {
  if (!notification) return;
  let parsedNoti: {
    app?: string;
    title?: string;
    text?: string;
    bigText?: string;
    groupedMessages?: Array<{ title?: string; text?: string }>;
  };
  try {
    parsedNoti = JSON.parse(notification);
  } catch {
    return;
  }

  // Strictly inspect SMS apps only (ignore WhatsApp, Gmail, Instagram, etc.)
  if (!parsedNoti.app || !ALLOWED_SMS_PACKAGES.has(parsedNoti.app)) {
    return;
  }

  const latestGrouped = parsedNoti.groupedMessages?.at(-1);
  const sender = (parsedNoti.title || latestGrouped?.title || "").trim();
  const body = (
    parsedNoti.bigText ||
    parsedNoti.text ||
    latestGrouped?.text ||
    ""
  ).trim();

  console.log("[BankSmsWatcher] Incoming SMS:", {
    app: parsedNoti.app,
    sender,
    bodyPreview: body.slice(0, 80),
  });

  if (!body) return;

  if (!BANK_SENDER_REGEX.test(sender) && !BANK_SENDER_REGEX.test(body)) {
    console.log("[BankSmsWatcher] Skipped: sender/body did not match BANK_SENDER_REGEX");
    return;
  }
  if (!TX_KEYWORD_REGEX.test(body)) {
    console.log("[BankSmsWatcher] Skipped: body did not match TX_KEYWORD_REGEX");
    return;
  }

  const hash = `${sender}:${body}`;
  if (hash === lastHash) return;

  const token = await getToken();
  if (!token) {
    console.log("[BankSmsWatcher] Skipped: no auth token");
    return;
  }

  try {
    const res = await fetch(`${API_URL}/api/transactions/parse-sms`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ rawText: body, fallbackDate: todayKey() }),
    });
    if (!res.ok) {
      console.log("[BankSmsWatcher] parse-sms failed:", res.status);
      return;
    }

    const data = await res.json();
    const parsed = data?.parsed;
    if (!parsed?.amountMinor) {
      console.log("[BankSmsWatcher] Skipped: no amountMinor parsed");
      return;
    }

    // Only lock lastHash after a successful parse so transient failures can retry
    lastHash = hash;

    const rupees = (Math.abs(parsed.amountMinor) / 100).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const kindLabel =
      parsed.type === "income"
        ? "Income"
        : parsed.type === "transfer"
          ? "Transfer"
          : "Expense";

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("bank-sms-alerts", {
        name: "Bank SMS Alerts",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const dedupeKey = `${parsed.bank}|${parsed.type}|${parsed.amountMinor}|${(
      parsed.payee ?? ""
    )
      .trim()
      .toLowerCase()}`;
    if (isDuplicateAlert(dedupeKey)) {
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${parsed.bank || sender || "Bank"} ${kindLabel}: Rs ${rupees}`,
        body: `${parsed.payee || body.slice(0, 60)} · Tap to review & save`,
        data: {
          action: "prefill_tx",
          prefill: {
            type: parsed.type,
            amountMinor: parsed.amountMinor,
            payee: parsed.payee ?? null,
            bank: parsed.bank ?? sender,
            suggestedAccountId: data.suggestedAccountId ?? null,
            suggestedCategoryId: data.suggestedCategoryId ?? null,
          } satisfies PrefillTxPayload,
        },
      },
      trigger:
        Platform.OS === "android" ? { channelId: "bank-sms-alerts" } : null,
    });
  } catch (err) {
    console.log("[BankSmsWatcher] Error:", err);
  }
}

export function isBankSmsNativeAvailable(): boolean {
  return (
    Platform.OS === "android" &&
    Boolean(RNAndroidNotificationListener?.getPermissionStatus)
  );
}

export function registerBankSmsHeadlessTask() {
  if (!isBankSmsNativeAvailable() || !RNAndroidNotificationListenerHeadlessJsName) {
    return;
  }
  AppRegistry.registerHeadlessTask(
    RNAndroidNotificationListenerHeadlessJsName,
    () => handleIncomingNotification
  );
}

export async function getBankSmsPermissionStatus(): Promise<boolean> {
  if (!isBankSmsNativeAvailable()) return false;
  const status = await RNAndroidNotificationListener.getPermissionStatus();
  return status === "authorized";
}

export async function requestBankSmsPermissions(): Promise<"ok" | "unavailable"> {
  if (!isBankSmsNativeAvailable()) {
    return "unavailable";
  }
  await Notifications.requestPermissionsAsync();
  const status = await RNAndroidNotificationListener.getPermissionStatus();
  if (status !== "authorized") {
    RNAndroidNotificationListener.requestPermission();
  }
  return "ok";
}