import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { formatMinorLK } from "../lib/theme";

export type MobileAccount = {
  id: string;
  name: string;
  type: string;
  openingBalanceMinor: number;
  balanceMinor: number;
  monthInMinor: number;
  monthOutMinor: number;
  colors: [string, string];
  color?: string | null;
};

function buildRings(seed: number): string[] {
  const cx = 260;
  const cy = 78;
  const steps = 72;
  const paths: string[] = [];
  for (let r = 12; r <= 84; r += 6) {
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const radius = r + 4 * Math.sin(t * (8 + seed) + r / 4);
      const x = cx + radius * 1.7 * Math.cos(t);
      const y = cy + radius * Math.sin(t);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }
    paths.push(`${d}Z`);
  }
  return paths;
}

export function BanknoteCard({
  account,
  onPress,
}: {
  account: MobileAccount;
  onPress?: () => void;
}) {
  const seed = useMemo(() => {
    let h = 0;
    for (let i = 0; i < account.id.length; i++) {
      h = (h * 31 + account.id.charCodeAt(i)) | 0;
    }
    return Math.abs(h) % 17;
  }, [account.id]);

  const rings = useMemo(() => buildRings(seed), [seed]);
  const gradId = `grad-${account.id}`;

  return (
    <Pressable onPress={onPress} style={styles.card}>
      <Svg
        viewBox="0 0 440 132"
        preserveAspectRatio="xMaxYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={account.colors[0]} />
            <Stop offset="1" stopColor={account.colors[1]} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="440" height="132" fill={`url(#${gradId})`} />
        {rings.map((d, idx) => (
          <Path
            key={idx}
            d={d}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.2}
            strokeWidth={0.8}
          />
        ))}
      </Svg>

      <View style={styles.topRow}>
        <Text style={styles.name}>{account.name}</Text>
        <Text style={styles.balance}>
          {account.balanceMinor < 0 ? "−" : ""}
          {formatMinorLK(account.balanceMinor)}
        </Text>
      </View>

      <Text style={styles.foot}>
        In {formatMinorLK(account.monthInMinor)}   Out{" "}
        {formatMinorLK(account.monthOutMinor)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    aspectRatio: 1.586,
    borderRadius: 20,
    overflow: "hidden",
    padding: 18,
    justifyContent: "space-between",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  name: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  balance: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  foot: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
  },
});