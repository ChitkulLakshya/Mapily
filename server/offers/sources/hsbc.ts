import * as cheerio from "cheerio";
import { readPage } from "../http.js";
import { tidy, type RawOffer, type Source } from "../source.js";

const url = "https://www.hsbc.bank.in/credit-cards/offers/";

export function parseHsbc(html: string): RawOffer[] {
  const $ = cheerio.load(html);
  const offers: RawOffer[] = [];
  let section = "";
  // Some offers are only for one card, and only the section heading says so.
  $("h2, .M-MASTERCARD").each((_, el) => {
    if (el.tagName === "h2") {
      section = tidy($(el).text());
      return;
    }
    const name = tidy($(el).find("h3").first().text());
    const body = tidy($(el).find(".master-card__text").text());
    const valid = body.search(/\s*Offer valid/i);
    if (!name || valid < 0) return;
    const said = body.slice(0, valid).replace(/\s*(T&Cs apply( \(PDF\))?|Find out more)\.?\s*/gi, " ").trim();
    const isBrand = !/^(earn|save|enjoy|get)\b/i.test(name);
    const card = section.match(/^(HSBC .+ Credit Card) offers$/i)?.[1];
    const href = $(el).find(".master-card__text a").first().attr("href");
    offers.push({
      title: isBrand ? said : `${name}. ${said}`,
      detail: body.slice(valid),
      merchant: isBrand ? name.replace(/^District by Zomato$/, "District") : "HSBC",
      categoryHint: section,
      payments: ["HSBC"],
      payWith: card ?? "HSBC credit card",
      url: href ? new URL(href, url).href : undefined,
    });
  });
  return offers;
}

export const hsbc: Source = { id: "hsbc", name: "HSBC India", url, read: async (signal) => parseHsbc(await readPage(url, signal)) };
