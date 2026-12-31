import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheCashTheme } from "../lib/theme";

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toIso(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

type Props = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = "Select date",
  allowClear = false,
  style,
}: Props) {
  const theme = useTheCashTheme();
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => {
    const date = value ? new Date(`${value}T00:00:00`) : new Date();
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }, [value]);

  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());
  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const days: (number | null)[] = Array(firstDay).fill(null);
    for (let day = 1; day <= daysInMonth; day += 1) days.push(day);
    return days;
  }, [viewYear, viewMonth]);

  function openPicker() {
    setViewYear(initial.getFullYear());
    setViewMonth(initial.getMonth());
    setOpen(true);
  }

  function changeMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  const selectToday = () => {
    const now = new Date();
    onChange(toIso(now.getFullYear(), now.getMonth(), now.getDate()));
    setOpen(false);
  };

  return (
    <View style={[styles.field, style]}>
      <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        onPress={openPicker}
        style={[
          styles.valueField,
          { borderColor: theme.line, backgroundColor: theme.surface },
        ]}
      >
        <Text style={{ fontSize: 14, color: value ? theme.ink : theme.muted }}>
          {value || placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={theme.muted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          onPress={() => setOpen(false)}
          style={styles.backdrop}
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.calendar,
              { backgroundColor: theme.surface, borderColor: theme.line },
            ]}
          >
            <View style={styles.monthHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => changeMonth(-1)}
                hitSlop={8}
                style={styles.monthArrow}
              >
                <Text style={{ color: theme.ink, fontSize: 22 }}>‹</Text>
              </Pressable>
              <Text
                style={{
                  color: theme.ink,
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => changeMonth(1)}
                hitSlop={8}
                style={styles.monthArrow}
              >
                <Text style={{ color: theme.ink, fontSize: 22 }}>›</Text>
              </Pressable>
            </View>

            <View style={styles.weekdays}>
              {DAYS.map((day) => (
                <Text
                  key={day}
                  style={[
                    styles.weekday,
                    { color: theme.muted, width: `${100 / 7}%` },
                  ]}
                >
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.days}>
              {cells.map((day, index) => {
                if (day === null) {
                  return (
                    <View
                      key={`empty-${index}`}
                      style={[styles.dayCell, { width: `${100 / 7}%` }]}
                    />
                  );
                }
                const iso = toIso(viewYear, viewMonth, day);
                const selected = value === iso;
                return (
                  <Pressable
                    key={iso}
                    accessibilityRole="button"
                    accessibilityLabel={`${MONTHS[viewMonth]} ${day}, ${viewYear}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      { width: `${100 / 7}%` },
                      selected && { backgroundColor: theme.ink },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? theme.paper : theme.ink,
                        fontSize: 14,
                        fontWeight: selected ? "700" : "400",
                      }}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.footer}>
              {allowClear && value ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  style={[styles.footerButton, { borderColor: theme.line }]}
                >
                  <Text style={{ color: theme.over, fontSize: 12 }}>
                    Clear
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={selectToday}
                  style={[styles.footerButton, { borderColor: theme.line }]}
                >
                  <Text
                    style={{
                      color: theme.ink,
                      fontSize: 12,
                      fontWeight: "500",
                    }}
                  >
                    Today
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={[styles.footerButton, { borderColor: theme.line }]}
              >
                <Text style={{ color: theme.muted, fontSize: 12 }}>Close</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    marginBottom: 6,
  },
  valueField: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 20,
  },
  calendar: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
  },
  monthHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  monthArrow: {
    padding: 8,
  },
  weekdays: {
    flexDirection: "row",
    marginBottom: 6,
  },
  weekday: {
    textAlign: "center",
    fontSize: 11,
    fontWeight: "600",
  },
  days: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
  },
  footerButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
});
