import * as cheerio from "cheerio";
import { readDate } from "../../../shared/offer.js";
import { readPage, Refused } from "../http.js";
import { tidy, type RawOffer, type Source } from "../source.js";

const url = "https://www.indusind.bank.in/pioneer/rewards-and-privileges/offers.html";
/** Pages read at once, to go easy on the bank. */
const LANES = 6;

interface Listed {
  merchant: string;
  url: string;
}

/** The brands on the list. It keeps ended offers, so what each one gives comes from its own page. */
export function parseIndusindList(html: string): Listed[] {
  const $ = cheerio.load(html);
  const found = $(".offers-options-content .title")
    .toArray()
    .map((el) => ({ merchant: tidy($(el).text()), href: $(el).nextUntil(".title").find('a[href*="/offers/"]').attr("href") }))
    .filter((o) => o.merchant && o.href)
    .map((o) => ({ merchant: o.merchant, url: new URL(o.href!, url).href }))
    .filter((o) => new URL(o.url).origin === new URL(url).origin);
  return [...new Map(found.map((o) => [o.url, o])).values()];
}

/** One offer's page, or undefined when it doesn't say when the offer ends. */
export function parseIndusindOffer(html: string, listed: Listed): RawOffer | undefined {
  const $ = cheerio.load(html);
  const box = $(".termsContent").first();
  const text = box.find("p, li").toArray().map((el) => tidy($(el).text())).join(". ");
  // Some pages give two end dates. The earlier one is the safe one.
  const [validTill] = [...text.matchAll(/(?:expires? on|validity date|valid (?:only )?(?:till|until))[\s:]*/gi)]
    .map((m) => readDate(text.slice(m.index + m[0].length, m.index + m[0].length + 20)))
    .filter((d) => d !== undefined)
    .sort();
  if (!validTill) return undefined;
  const code = tidy($(".couponCode").first().text());
  const pay = text.match(/pay via indus[il]nd ([^.]*?cards?)\b/i)?.[1] ?? "";
  const kinds = ["credit", "debit"].filter((k) => new RegExp(k, "i").test(pay));
  return {
    title: tidy($(".headingEnjoy .sub-heading").first().text()),
    merchant: listed.merchant,
    url: listed.url,
    categoryHint: "shopping",
    code: /^[A-Z0-9]{4,20}$/.test(code) ? code : undefined,
    payments: ["IndusInd"],
    payWith: `IndusInd ${kinds.length ? `${kinds.join(" or ")} ` : ""}card`,
    terms: box.find("ol, ul").first().find("li").toArray().map((el) => tidy($(el).text())),
    validTill,
  };
}

async function read(signal: AbortSignal): Promise<RawOffer[]> {
  const waiting = parseIndusindList(await readPage(url, signal));
  const offers: RawOffer[] = [];
  const lane = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      try {
        const offer = parseIndusindOffer(await readPage(next.url, signal), next);
        if (offer) offers.push(offer);
      } catch (err) {
        // The list can link to a page that's gone. Any other failure would lose a real offer unseen,
        // so the whole read fails and the saved copy is shown instead.
        if (!(err instanceof Refused)) throw err;
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return offers;
}

export const indusind: Source = { id: "indusind", name: "IndusInd Bank", url, read };
