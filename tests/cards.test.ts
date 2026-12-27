import { describe, expect, it } from "vitest";
import { cardChoices } from "../src/lib/cards";
import { brandOfPlace, canPay, type Offer } from "../src/lib/offers";

const offer = (bank: string, payWith: string, title = "10% off"): Offer => ({
  id: payWith, sourceId: "t", sourceName: "T", url: "https://bank.test", title, merchant: "KFC", payments: [bank], payWith,
  category: "Food & dining", discount: { percent: 10 }, fetchedAt: "2026-12-27T00:00:00Z",
});
const amex = offer("Axis Bank", "Axis Bank American Express credit card");
const either = offer("Axis Bank", "Axis Bank credit or debit card");
const master = offer("Axis Bank", "Axis Bank Mastercard credit or debit card");
const emi = offer("Axis Bank", "Axis Bank credit card EMI");
const taj = offer("HSBC", "HSBC Taj Credit Card");
const hsbc = offer("HSBC", "HSBC credit card");
const icici = offer("ICICI Bank", "ICICI Bank credit card, debit card or net banking");

describe("canPay", () => {
  it.each<[string, Offer, string[], boolean]>([
    ["another bank", amex, ["HSBC"], false],
    ["a bank, with no card picked yet", amex, ["Axis Bank"], true],
    ["the right network", amex, ["Axis Bank", "Axis Bank American Express credit card"], true],
    ["the wrong network", amex, ["Axis Bank", "Axis Bank Visa credit card"], false],
    ["any of several cards", amex, ["Axis Bank", "Axis Bank Visa credit card", "Axis Bank American Express credit card"], true],
    ["the right network on a debit card", master, ["Axis Bank", "Axis Bank Mastercard debit card"], true],
    ["the wrong kind of card", emi, ["Axis Bank", "Axis Bank Visa debit card"], false],
    ["an offer open to any network", either, ["Axis Bank", "Axis Bank RuPay debit card"], true],
    ["a plain card for a named card's offer", taj, ["HSBC", "HSBC credit card"], false],
    ["a named card for its own offer", taj, ["HSBC", "HSBC Taj credit card"], true],
    ["a named card for a general offer", hsbc, ["HSBC", "HSBC Taj credit card"], true],
    ["net banking", icici, ["ICICI Bank", "ICICI Bank net banking"], true],
    ["cards from a different bank", amex, ["Axis Bank", "HSBC", "HSBC credit card"], true],
    ["a bank that says nothing about cards", offer("SBI Card", "SBI Card"), ["SBI Card"], true],
  ])("%s", (_, o, wallet, want) => expect(canPay(o, wallet)).toBe(want));

  it("leaves out offers for people who don't have the card yet", () =>
    expect(canPay(offer("HSBC", "HSBC credit card", "Apply for an HSBC credit card and get ₹200 off"), ["HSBC"])).toBe(false));
});

describe("cardChoices", () => {
  it("asks for the network only when offers depend on it", () => {
    expect(cardChoices("Axis Bank", [amex, either], [])).toEqual([
      "Axis Bank Visa credit card", "Axis Bank Mastercard credit card", "Axis Bank RuPay credit card", "Axis Bank American Express credit card",
      "Axis Bank Visa debit card", "Axis Bank Mastercard debit card", "Axis Bank RuPay debit card",
    ]);
    expect(cardChoices("HSBC", [taj, hsbc], [])).toEqual(["HSBC credit card", "HSBC Taj credit card"]);
    expect(cardChoices("ICICI Bank", [icici], [])).toEqual(["ICICI Bank credit card", "ICICI Bank debit card", "ICICI Bank net banking"]);
  });
  it("asks nothing when every offer takes the same card", () => {
    expect(cardChoices("SBI Card", [offer("SBI Card", "SBI Card")], [])).toEqual([]);
    expect(cardChoices("HSBC", [hsbc], [])).toEqual([]);
  });
  it("keeps a picked card on show after its offers end", () =>
    expect(cardChoices("HSBC", [hsbc], ["HSBC", "HSBC Taj credit card"])).toContain("HSBC Taj credit card"));
});

it("knows a branch from a place that only shares a word with an app", () => {
  expect(brandOfPlace("KFC Madhapur")).toBe("KFC");
  expect(brandOfPlace("Subko at District 150")).toBeUndefined();
});
