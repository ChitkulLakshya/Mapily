import { describe, expect, it } from "vitest";
import { parseAxis, parseAxisTerms } from "../server/offers/sources/axis";
import { parseHsbc } from "../server/offers/sources/hsbc";
import { parseIcici } from "../server/offers/sources/icici";
import { parseSbi } from "../server/offers/sources/sbi";
import { toOffer, type RawOffer, type Source } from "../server/offers/source";
import { categoryOf, readDiscount, savingOn } from "../shared/offer";

const src: Source = { id: "t", name: "T", url: "https://bank.test/offers", read: async () => [] };
const offer = (raw: RawOffer) => toOffer(src, raw, "2026-12-25T06:00:00Z")!;

describe("Axis Bank", () => {
  const card = (href: string, title: string, tags: string, code = "") => `
    <div class="compare-card"><span class="span-cont">${tags}</span><h3 class="Hide-Title">${title}</h3>
      <div class="code-cont">${code}</div><div class="valid-date-cont">Valid till 31 Dec 2026</div>
      <a class="knowmore" href="${href}">Know more</a></div>`;

  it("reads a card", () => {
    const [raw] = parseAxis(card("/offers/swiggy-offers/up-to-inr-150-off", "Up to INR 150 off on Swiggy", "Credit Card | Amex Offers | Food", "AMEX150"));
    expect(offer({ ...raw, terms: ["Get up to INR 150 off on minimum spends of INR 600.", "The offer is applicable only on Saturdays."] })).toMatchObject({
      merchant: "Swiggy",
      code: "AMEX150",
      payWith: "Axis Bank American Express credit card",
      category: "Food & dining",
      discount: { cap: 150, min: 600 },
      onlyOn: "Saturdays",
      validTill: "2026-12-31",
      url: "https://www.axis.bank.in/offers/swiggy-offers/up-to-inr-150-off",
    });
  });
  it("reads conditions from the offer's page, not from pop-ups", () =>
    expect(parseAxisTerms(`<div class="modal-content"><div class="scroll-slider"><li>Pop-up</li></div></div>
      <div class="cont-wrap"><div class="scroll-slider"><ul><li>Once per user.</li><li>Click here for more</li></ul></div></div>`)).toEqual(["Once per user."]));
  it("keeps both codes when the bank gives two", () =>
    expect(offer({ title: "Up to ₹150 off on Zomato", code: "AMEXWEEKEND", terms: ["Use coupon code AMEXNETWORK to avail this offer"] }))
      .toMatchObject({ code: "AMEXWEEKEND", otherCode: "AMEXNETWORK" }));
});

describe("SBI Card", () => {
  const entry = (offerId: string, text: string, city = "All Cities") => ({
    offerId, text, category: "dept-stores", city, startDate: "2026-12-01", endDate: "2026-12-31",
  });
  const page = (...offer: object[]) => `<script>var x=1; var offerData=${JSON.stringify({ offers: { offer } })};</script>`;

  it("reads the catalogue in the page", () => {
    const [raw] = parseSbi(page(entry("Spencers-21dec26.page", "5% Instant Discount")));
    expect(offer(raw)).toMatchObject({ merchant: "Spencers", title: "5% Instant Discount at Spencers", category: "Groceries", cities: undefined });
  });
  it("leaves out EMI-only and festival entries", () =>
    expect(parseSbi(page(entry("sbi-life", "Pay your Insurance premiums in EMIs"), entry("akshay-tritiya", "Up to 50% off for Akshay Tritiya Festival")))).toEqual([]));
  it("keeps only offers that run in a city we cover", () => {
    const [kochi, hyd] = parseSbi(page(entry("a-shop", "5% off", "Kochi"), entry("b-shop", "5% off", "Hyderabad;Kochi")));
    expect(toOffer(src, kochi, "2026-12-25T06:00:00Z")).toBeUndefined();
    expect(offer(hyd).cities).toEqual(["hyderabad"]);
  });
  it("fails loudly when the page changes shape", () => expect(() => parseSbi("<p>New site</p>")).toThrow("not found"));
});

it("HSBC: reads the card an offer is limited to from its section", () => {
  const [raw] = parseHsbc(`<h2>HSBC Taj Credit Card offers</h2><div class="M-MASTERCARD"><h3>Klook</h3>
    <div class="master-card__text">Enjoy 20% off up to INR 2,500 Offer valid until 31 December 2026. <a href="/x">T&amp;Cs</a></div></div>`);
  expect(offer(raw)).toMatchObject({
    merchant: "Klook", payWith: "HSBC Taj Credit Card", discount: { percent: 20, cap: 2500 }, validTill: "2026-12-31",
  });
});

it("ICICI: strips markup and names the brand", () => {
  const card = {
    pagePath: "/offers/cleartax", offerTitle: "<h1>Up to 75% off on tax filing.</h1>\r\n", offerDesp1: "Up to 75% discount",
    offerPromoCode: "NA", offerPromoCodeText: "ICICI Bank Credit Cards", brandName: "clearTax", categoryLink: "/x/other",
    startDate: "2026-01-01T00:00", endDate: "2026-12-31T00:00",
  };
  expect(offer(parseIcici(JSON.stringify({ cards: [card] }))[0])).toMatchObject({
    merchant: "ClearTax", title: "Up to 75% discount. Up to 75% off on tax filing.", category: "Other", code: undefined,
  });
});

describe("wording found on the real pages", () => {
  it.each([
    ["10% instant cash back up ₹5,000 on Eureka Forbes", { percent: 10, cap: 5000 }],
    ["Upgrade to iPhone 17 at 75% of the price", {}],
    ["Get ₹500 off on minimum shopping of ₹2,999 on Bata", { flat: 500, min: 2999 }],
    ["Get additional discount of ₹3,000 on Air India", { flat: 3000 }],
    ["Up to 6,000 Instant Discount at Nothing", { cap: 6000 }],
    ["10% / Flat Instant Discount at realme", { percent: 10, upTo: true }],
  ])("%s", (text, want) => expect(readDiscount(text)).toEqual(want));

  it("never turns an 'up to' headline into a sure saving", () =>
    expect(offer({ title: "Up to ₹1000 Off with EazyDiner", detail: "Get ₹1000* off & more" }).discount.flat).toBeUndefined());
  it("gives no saving for an offer that needs a new card", () =>
    expect(offer({ title: "Apply for an HSBC credit card and get ₹200 off", merchant: "Starbucks" }).discount).toEqual({}));
  it("mends a doubled rupee sign", () => expect(offer({ title: "25% off up to inr ₹8,000 on Lloyd", merchant: "Lloyd" }).title).toContain("up to ₹8,000"));
  it("does not file phones on EMI under food", () =>
    expect(categoryOf("Swiggy Up to ₹2,500 discount on EMI orders above ₹40,000", "Food")).toBe("Shopping"));
});

it("shows a ceiling only once the bill reaches the minimum", () => {
  expect(savingOn(800, { cap: 150, min: 600 })).toEqual({ amount: 150, short: 0, atMost: true });
  expect(savingOn(500, { cap: 150, min: 600 })).toEqual({ amount: 0, short: 100 });
});

it("works out no saving from a discount on making charges only", () => {
  const d = offer({ title: "20% discount on making charges for gold jewellery", merchant: "Joyalukkas" }).discount;
  expect(d).toMatchObject({ percent: 20, partOnly: true });
  expect(savingOn(10_000, d)).toBeUndefined();
});

it("ignores Axis links that leave the bank's site", () =>
  expect(parseAxis('<div class="compare-card"><h3 class="Hide-Title">5% off</h3><a class="knowmore" href="https://elsewhere.test/offers/x-offers/y"></a></div>')[0].url).toBeUndefined());

it("ICICI: keeps every way to pay", () => {
  const card = { pagePath: "/x", offerTitle: "Surat Diamond", offerDesp1: "20% off", offerPromoCode: "NA", brandName: "Surat Diamond", categoryLink: "/x", startDate: "2026-01-01", endDate: "2026-12-31" };
  const pay = (offerPromoCodeText: string) => parseIcici(JSON.stringify({ cards: [{ ...card, offerPromoCodeText }] }))[0].payWith;
  expect(pay("Pay using ICICI Bank Credit, Debit Cards & Net Banking")).toBe("ICICI Bank credit card, debit card or net banking");
  expect(pay("with ICICI Bank Credit Card and ICICI Bank Credit Card EMI")).toBe("ICICI Bank credit card or credit card EMI");
  expect(pay("Use ICICI Bank Credit Cards")).toBe("ICICI Bank credit card");
  expect(pay("Only on ICICI Bank Debit Card EMI")).toBe("ICICI Bank debit card EMI");
  expect(pay("Pay with ICICI Bank Debit Cards or Credit Card EMI")).toBe("ICICI Bank debit card or credit card EMI");
  expect(pay("Pay with ICICI Bank EMI")).toBe("ICICI Bank EMI");
});
