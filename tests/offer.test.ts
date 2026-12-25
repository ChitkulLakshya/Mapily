import { describe, expect, it } from "vitest";
import {
  categoryOf, daysLeft, findMerchant, findPayments, isCurrent, readCode, readDate, readDiscount, readExpiry, savingOn,
  type Offer,
} from "../shared/offer";

describe("readDiscount", () => {
  it.each([
    ["10% off up to ₹500 on a minimum order of Rs. 1,500", { percent: 10, cap: 500, min: 1500 }],
    ["Flat Rs.150 off on orders above Rs.499", { flat: 150, min: 499 }],
    ["Get up to ₹100 off", { cap: 100 }],
    ["Flat Rs 20 Cashback on Dominos!", { flat: 20 }],
    ["50% off up to Rs. 100, min order value Rs 159", { percent: 50, cap: 100, min: 159 }],
    ["Up to 60% off", { percent: 60, upTo: true }],
    ["Up to ₹80 off on orders of ₹299 or more", { cap: 80, min: 299 }],
    ["Buy one get one free", {}],
  ])("%s", (text, want) => expect(readDiscount(text)).toEqual(want));
});

describe("dates", () => {
  it.each([
    ["Valid till 31 December 2026", "2026-12-31"],
    ["till 31st Mar'24", "2024-03-31"],
    ["Offer expires on 31-12-2025", "2025-12-31"],
    ["valid until Jun 30, 2026", "2026-06-30"],
    ["Valid from 1 Dec 2026 to 15 Jan 2027", "2027-01-15"],
    ["No date given", undefined],
  ])("%s", (text, want) => expect(readExpiry(text)).toBe(want));

  it("rejects impossible days", () => expect(readDate("31 Feb 2026")).toBeUndefined());
});

it("finds codes but not ordinary words", () => {
  expect(readCode("Use code: FIRSTTIME to get 50% off")).toBe("FIRSTTIME");
  expect(readCode("Coupon code HUT300")).toBe("HUT300");
  expect(readCode("No code required")).toBeUndefined();
});

it("names merchants and payments", () => {
  expect(findMerchant("15% off on Swiggy Dineout")).toBe("Swiggy Dineout");
  expect(findMerchant("Dominos")).toBe("Domino's");
  expect(findPayments("ICICI Bank credit card via UPI")).toEqual(["ICICI Bank"]);
});

describe("savingOn", () => {
  it("applies the cap", () => expect(savingOn(2000, { percent: 50, cap: 120 })).toEqual({ amount: 120, short: 0 }));
  it("says how much more to spend", () => expect(savingOn(300, { flat: 100, min: 499 })).toEqual({ amount: 0, short: 199 }));
  it("never exceeds the bill", () => expect(savingOn(50, { flat: 100 })).toEqual({ amount: 50, short: 0 }));
  it("gives no figure for a best-case percentage", () =>
    expect(savingOn(500, { percent: 60, upTo: true })).toBeUndefined());
  it("gives no figure for a bare ceiling", () => expect(savingOn(500, { cap: 100 })).toBeUndefined());
});

it("keeps an offer through its last day", () => {
  const o = { validTill: "2026-12-31" } as Offer;
  expect(isCurrent(o, "2026-12-31")).toBe(true);
  expect(isCurrent(o, "2027-01-01")).toBe(false);
  expect(daysLeft(o, "2026-12-29")).toBe(2);
});

it("sorts offers into categories", () => {
  expect(categoryOf("Swiggy Instamart Up to ₹150 off")).toBe("Groceries");
  expect(categoryOf("KFC Get free large fries")).toBe("Food & dining");
  expect(categoryOf("Woodland 5% cashback", "fashion-n-lifestyle")).toBe("Shopping");
  expect(categoryOf("Hudle racquet courts")).toBe("Other");
});
