import { describe, it, expect } from "vitest";
import { parseBankSms } from "./sms-parser";

describe("parseBankSms", () => {
  it("parses a Commercial Bank POS debit SMS", () => {
    const sms =
      "ComBank: Purchase of LKR 2,450.00 at KEELLS SUPER COLOMBO on 08-Dec-2026 using Card XXXX4821. Avl Bal LKR 45,120.50";

    expect(parseBankSms(sms)).toEqual({
      bank: "Commercial Bank",
      type: "expense",
      amountMinor: 245000,
      date: "2026-12-08",
      payee: "KEELLS SUPER COLOMBO",
      accountHint: "4821",
      rawText: sms,
    });
  });

  it("parses a Sampath Vishwa account credit SMS", () => {
    const sms =
      "Your Sampath A/C 1094XXXX7712 has been credited with Rs. 125,000.00 from ACME TECHNOLOGIES on 01/12/2026. Ref: SAL12";

    expect(parseBankSms(sms)).toEqual({
      bank: "Sampath Bank",
      type: "income",
      amountMinor: 12500000,
      date: "2026-12-01",
      payee: "ACME TECHNOLOGIES",
      accountHint: "7712",
      rawText: sms,
    });
  });

  it("parses a FriMi wallet payment and uses fallbackDate when date is absent", () => {
    const sms = "FriMi: You paid Rs. 850 at PickMe Food. Avl Bal Rs. 3,150.00";

    expect(parseBankSms(sms, { fallbackDate: "2026-12-08" })).toEqual({
      bank: "FriMi",
      type: "expense",
      amountMinor: 85000,
      date: "2026-12-08",
      payee: "PickMe Food",
      accountHint: null,
      rawText: sms,
    });
  });

  it("returns null for OTP or non-transaction SMS messages", () => {
    expect(
      parseBankSms("Your HNB OTP is 492810. Do not share this code with anyone.")
    ).toBeNull();
    expect(parseBankSms("   ")).toBeNull();
  });
});