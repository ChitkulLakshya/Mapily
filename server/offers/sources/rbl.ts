import * as cheerio from "cheerio";
import { readDate, readDiscount } from "../../../shared/offer.js";
import { readPage } from "../http.js";
import { nameFromSlug, tidy, type RawOffer, type Source } from "../source.js";

const site = "https://www.rbl.bank.in";
const CARDS = [["155357", "credit card"], ["155356", "debit card"]] as const;
const restaurants = `${site}/static-pages/participating-restaurants-for-dining-program`;
const MAX_PAGES = 8;

export function parseRbl(html: string, card: string): RawOffer[] {
  const $ = cheerio.load(html);
  return $(".offer-card-adj")
    .toArray()
    .map((el): RawOffer => {
      const text = (sel: string) => tidy($(el).find(sel).first().text());
      const href = $(el).find('a[href*="/offers-and-promotions/"]').attr("href") ?? "";
      const title = text(".field_title");
      const tags = $(el).find(".list-group-item").toArray().map((t) => tidy($(t).text())).join(", ");
      // The logo's label is the shop's name, except when it is a whole sentence.
      const label = tidy($(el).find("img[alt]").first().attr("alt"));
      return {
        title,
        merchant: label && label.length <= 25 ? label : nameFromSlug(href.split("/").pop()!, title),
        categoryHint: tags,
        payments: ["RBL Bank"],
        payWith: `RBL Bank ${card}${/\bEMI\b/.test(`${title} ${tags}`) ? " EMI" : ""}`,
        validTill: readDate(text(".field_offer_expiration_date")),
        // Conditions are in one PDF for every offer. A headline that states its minimum bill stands on its own.
        termsUnread: readDiscount(title).min === undefined || undefined,
        url: new URL(href, site).href,
      };
    })
    // Entries with no end date are the bank's own services. Enterprise cards are for companies.
    .filter((o) => o.validTill && !/^attractive offers/i.test(o.title) && !/enterprise/i.test(`${o.title} ${o.url}`));
}

/** Restaurants with a discount for eating there. The bank gives no end dates and handles these by phone. */
export function parseRblRestaurants(html: string): RawOffer[] {
  const $ = cheerio.load(html);
  const table = $("table").filter((_, el) => /restaurant/i.test($(el).find("th").first().text())).first();
  const terms = table.closest(".field__item").find("ol li").toArray().map((el) => tidy($(el).text()));
  return table
    .find("tr")
    .toArray()
    .map((row) => $(row).find("td").toArray().map((el) => tidy($(el).text())))
    .filter((cells) => cells.length === 3 && cells[0] && cells[1])
    .map(([name, title, city]): RawOffer => ({
      title: title.replace(/^./, (c) => c.toUpperCase()),
      merchant: name.replace(/\s+hyd$/i, "").replace(/\b([A-Z])([A-Z]{4,})\b/g, (_, first, rest) => first + rest.toLowerCase()),
      cities: [city],
      payments: ["RBL Bank"],
      payWith: "RBL Bank card",
      terms,
      atVenue: true,
      checkFirst: "Call RBL Bank Concierge first, to book and to check it's still running",
      url: restaurants,
    }));
}

async function readList(type: string, card: string, signal: AbortSignal): Promise<RawOffer[]> {
  const found: RawOffer[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const html = await readPage(`${site}/offers?type=${type}&page=${page}`, signal);
    found.push(...parseRbl(html, card));
    if (!new RegExp(`[?&;]page=${page + 1}\\b`).test(html)) break;
  }
  return found;
}

export const rbl: Source = {
  id: "rbl",
  name: "RBL Bank",
  url: `${site}/offers`,
  read: async (signal) =>
    (await Promise.all([
      ...CARDS.map(([type, card]) => readList(type, card, signal)),
      readPage(restaurants, signal).then(parseRblRestaurants),
    ])).flat(),
};
