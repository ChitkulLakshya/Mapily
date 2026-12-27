import * as cheerio from "cheerio";
import { readPage } from "../http.js";
import { nameFromSlug, tidy, type RawOffer, type Source } from "../source.js";
import { categoryOf, readDate } from "../../../shared/offer.js";

const url = "https://www.axis.bank.in/offers";

const NETWORKS: [RegExp, string][] = [
  [/amex/i, "American Express"],
  [/rupay/i, "RuPay"],
  [/visa/i, "Visa"],
  [/mastercard/i, "Mastercard"],
];

/** Turns tags like "Credit Card | RuPay Offers | Travel" into "Axis Bank RuPay credit card". */
function payWith(tags: string): string {
  const network = NETWORKS.find(([re]) => re.test(tags))?.[1];
  const kinds = [];
  if (/credit card(?! emi)/i.test(tags)) kinds.push("credit");
  if (/debit card/i.test(tags)) kinds.push("debit");
  const card = kinds.length ? `${kinds.join(" or ")} card` : "";
  const emi = /credit card emi/i.test(tags) ? "credit card EMI" : "";
  return ["Axis Bank", network, [card, emi].filter(Boolean).join(" or ") || "card"].filter(Boolean).join(" ");
}

/** How long one offer's own page may take. A slow one must not cost the whole list. */
const TERMS_MS = 8_000;

/** Detail pages get fetched, so only links within the bank's own site count. */
function ownPage(href: string): string | undefined {
  if (!href) return undefined;
  const page = new URL(href, url);
  return page.origin === new URL(url).origin ? page.href : undefined;
}

export function parseAxis(html: string): RawOffer[] {
  const $ = cheerio.load(html);
  return $(".compare-card")
    .toArray()
    .map((el): RawOffer => {
      const text = (sel: string) => tidy($(el).find(sel).first().text());
      const href = $(el).find("a.knowmore").attr("href") ?? "";
      const title = text(".Hide-Title");
      const codes = text(".code-cont").match(/\b(?=[A-Z0-9]*\d|[A-Z]{4})[A-Z0-9]{4,20}\b/g) ?? [];
      const slug = href.split("/")[2]?.replace(/-offers$/, "") ?? "";
      const more = text(".section-desc");
      return {
        title,
        detail: [more !== title && more, codes.length > 1 && `Codes: ${codes.join(", ")}`].filter(Boolean).join(". "),
        merchant: { "dining-delights": "EazyDiner", international: "Axis Bank" }[slug] ?? nameFromSlug(slug, title),
        categoryHint: text(".span-cont"),
        code: codes.length === 1 ? codes[0] : undefined,
        payments: ["Axis Bank"],
        payWith: payWith(text(".span-cont")),
        validTill: readDate(text(".valid-date-cont")),
        url: ownPage(href),
      };
    });
}

/** The conditions listed on an offer's own page. */
export function parseAxisTerms(html: string): string[] {
  const $ = cheerio.load(html);
  return $(".cont-wrap .scroll-slider li").toArray().map((el) => tidy($(el).text())).filter((t) => t && !/click here/i.test(t));
}

/**
 * The list leaves out minimum bills, weekdays and codes. Those are on each offer's page,
 * which is read only for food and groceries so the bank isn't asked for 100+ pages at a time.
 */
async function withTerms(offer: RawOffer, signal: AbortSignal): Promise<RawOffer> {
  const category = categoryOf(`${offer.merchant} ${offer.title}`, offer.categoryHint);
  if (category !== "Food & dining" && category !== "Groceries") return offer;
  if (!offer.url) return { ...offer, termsUnread: true };
  try {
    const terms = parseAxisTerms(await readPage(offer.url, AbortSignal.any([signal, AbortSignal.timeout(TERMS_MS)])));
    return { ...offer, terms, termsUnread: !terms.length || undefined };
  } catch {
    return { ...offer, termsUnread: true }; // Still a real offer, but its limits are unknown.
  }
}

export const axis: Source = {
  id: "axis",
  name: "Axis Bank",
  url,
  read: async (signal) => Promise.all(parseAxis(await readPage(url, signal)).map((o) => withTerms(o, signal))),
};
