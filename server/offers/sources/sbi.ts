import * as cheerio from "cheerio";
import { readPage } from "../http.js";
import { brandName, type RawOffer, type Source } from "../source.js";

interface SbiOffer {
  offerId: string;
  text: string;
  category: string;
  city: string;
  startDate: string;
  endDate: string;
}

const url = "https://www.sbicard.com/en/personal/offers.page";

/** The page carries its whole catalogue in a script, as `var offerData={...};`. */
export function parseSbi(html: string): RawOffer[] {
  const $ = cheerio.load(html);
  const script = $("script").toArray().map((el) => $(el).text()).find((t) => t.includes("var offerData="));
  if (!script) throw new Error("offer catalogue not found");
  const start = script.indexOf("{", script.indexOf("var offerData="));
  const end = script.indexOf("};", start);
  const list: SbiOffer[] = JSON.parse(script.slice(start, end + 1)).offers.offer;

  return list
    // Entries with no text, or only an EMI option, take nothing off the price. Festival pages name no shop.
    .filter((o) => o.text.trim() && !/\bEMIs?\b|\bfestival\b/i.test(o.text))
    .map((o) => {
      const slug = o.offerId
        .replace(/\.page$/, "")
        .replace(/-\d{0,2}[a-z]{3,5}\d{2,4}$/i, "")
        .replace(/-/g, " ")
        .replace(/\b[a-z]/g, (c) => c.toUpperCase());
      const merchant = brandName(slug);
      const cities = o.city.split(/[;,]/).map((c) => c.trim()).filter(Boolean);
      return {
        title: new RegExp(merchant, "i").test(o.text) ? o.text : `${o.text.trim().replace(/\.$/, "")} at ${merchant}`,
        merchant,
        url: `https://www.sbicard.com/en/personal/offers/offer-detail.page?offer-id=${encodeURIComponent(o.offerId)}`,
        categoryHint: o.category,
        payments: ["SBI Card"],
        payWith: "SBI Card",
        validFrom: o.startDate,
        validTill: o.endDate,
        cities: cities.some((c) => /^all cities$/i.test(c)) ? [] : cities,
      };
    });
}

export const sbi: Source = {
  id: "sbi-card",
  name: "SBI Card",
  url,
  read: async (signal) => parseSbi(await readPage(url, signal)),
};
