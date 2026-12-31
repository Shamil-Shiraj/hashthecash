import * as Notifications from "expo-notifications";

export type ReminderRule = {
  id: string;
  payee: string | null;
  note: string | null;
  amountMinor: number;
  nextRunDate: string;
  isActive: boolean;
};

export async function syncRecurringReminders(
  rules: readonly ReminderRule[]
) {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    if (requested.status !== "granted") return;
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    if (item.content.data?.kind === "recurring_reminder") {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const now = new Date();
  for (const rule of rules) {
    if (!rule.isActive) continue;

    const [year, month, day] = rule.nextRunDate.split("-").map(Number);
    const triggerDate = new Date(year, month - 1, day, 9, 0, 0, 0);
    if (triggerDate <= now) continue;

    const title = rule.payee || rule.note || "Recurring bill";
    const amount = (rule.amountMinor / 100).toLocaleString("en-LK");

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Bill due today: ${title}`,
        body: `Rs ${amount} is due today (${rule.nextRunDate}). Open #TheCash to log it.`,
        data: { kind: "recurring_reminder", ruleId: rule.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });
  }
}
