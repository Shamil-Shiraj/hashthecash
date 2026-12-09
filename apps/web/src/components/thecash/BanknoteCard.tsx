"use client";

import { useMemo } from "react";
import {
  accountSeed,
  buildBanknoteRings,
  formatMinorLK,
} from "@/lib/ui/thecash";

export type BanknoteAccount = {
  id: string;
  name: string;
  type: string;
  balanceMinor: number;
  monthInMinor: number;
  monthOutMinor: number;
  from: string;
  to: string;
};

export function BanknoteCard({
  account,
  selected = false,
  dimmed = false,
  onClick,
}: {
  account: BanknoteAccount;
  selected?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
}) {
  const rings = useMemo(
    () => buildBanknoteRings(accountSeed(account.id)),
    [account.id]
  );

  const ariaLabel = `${account.name}, balance ${formatMinorLK(account.balanceMinor)} rupees.${
    onClick
      ? selected
        ? " Showing only this account. Tap to show all."
        : " Show only this account."
      : ""
  }`;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={onClick ? selected : undefined}
      aria-label={ariaLabel}
      className={`tc-note ${dimmed ? "opacity-60" : ""}`}
      style={
        {
          "--c": account.from,
          "--c2": account.to,
        } as React.CSSProperties
      }
    >
      <svg viewBox="0 0 440 132" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        {rings.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.2}
            strokeWidth={0.8}
          />
        ))}
      </svg>

      <div className="tc-note-top">
        <span className="tc-note-name">{account.name}</span>
        <span className="tc-num tc-note-bal">
          {account.balanceMinor < 0 ? "−" : ""}
          {formatMinorLK(account.balanceMinor)}
        </span>
      </div>

      <div className="tc-note-foot">
        In {formatMinorLK(account.monthInMinor)} &nbsp;&nbsp; Out{" "}
        {formatMinorLK(account.monthOutMinor)}
      </div>
    </button>
  );
}