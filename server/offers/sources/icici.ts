import { readPage } from "../http.js";
import { tidy, type RawOffer, type Source } from "../source.js";

interface IciciCard {
  pagePath: string;
  offerTitle: string;
  offerDesp1: string;
  offerPromoCode: string;
  offerPromoCodeText: string;
  brandName: string;
  categoryLink: string;
  startDate: string;
  endDate: string;
}

const site = "https://www.icici.bank.in";
// The list the bank's own offers page loads. It returns the offers running now.
const list = `${site}/content/icicibank.offersearch.json?searchPath=/content/icicibank/in/en/offers&start=0`;

const NOT_A_BRAND = /^(emi offers|debit card|credit card|travel|shopping|dining|food|net banking|other offers)$/i;

/** Some fields arrive with markup in them. */
const plain = (s: string) => tidy(s.replace(/<[^>]*>/g, " "));

/** "Credit, Debit Cards & Net Banking" → "ICICI Bank credit card, debit card or net banking". */
function payWith(text: string): string {
  const ways = [
    /credit(?! cards? emi)/i.test(text) && "credit card",
    /debit(?! cards? emi)/i.test(text) && "debit card",
    /credit cards? emi/i.test(text) && "credit card EMI",
    /debit cards? emi/i.test(text) && "debit card EMI",
    /(?<!(credit|debit) cards? )\bemi\b/i.test(text) && "EMI",
    /net\s?banking/i.test(text) && "net banking",
  ].filter(Boolean);
  return `ICICI Bank ${ways.join(", ").replace(/, ([^,]*)$/, " or $1") || "card"}`;
}

export function parseIcici(json: string): RawOffer[] {
  const { cards } = JSON.parse(json) as { cards: IciciCard[] };
  return cards.map((c) => {
    const what = plain(c.offerDesp1);
    const heading = plain(c.offerTitle);
    const merchant = NOT_A_BRAND.test(c.brandName) ? heading.replace(/\s+offer$/i, "") : c.brandName;
    return {
      title: heading.toLowerCase().includes(merchant.toLowerCase()) ? `${what} on ${merchant}` : `${what}. ${heading}`,
      detail: c.offerPromoCodeText,
      merchant: merchant.replace(/^./, (l) => l.toUpperCase()),
      categoryHint: c.categoryLink.split("/").pop(),
      code: /^[A-Z0-9]{4,20}$/.test(c.offerPromoCode) ? c.offerPromoCode : undefined,
      payments: ["ICICI Bank"],
      payWith: payWith(`${c.offerPromoCodeText} ${c.offerPromoCode}`),
      validFrom: c.startDate.slice(0, 10),
      validTill: c.endDate.slice(0, 10),
      url: new URL(c.pagePath, site).href,
    };
  });
}

export const icici: Source = {
  id: "icici",
  name: "ICICI Bank",
  url: `${site}/offers`,
  read: async (signal) => parseIcici(await readPage(list, signal, "application/json")),
};
