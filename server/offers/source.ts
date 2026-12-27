import { createHash } from "node:crypto";
import {
  categoryOf, findMerchant, findPayments, needsNewCard, readCode, readDiscount, readExpiry, readOnlyOn, todayInIndia, type Discount, type Offer,
} from "../../shared/offer.js";

export interface Source {
  id: string;
  name: string;
  /** The page a person would open to see these offers. */
  url: string;
  /** Should stop and reject once the signal fires. */
  read(signal: AbortSignal): Promise<RawOffer[]>;
}

/** What a source reads off a page. Anything left out is worked out from the text. */
export interface RawOffer {
  title: string;
  detail?: string;
  url?: string;
  merchant?: string;
  code?: string;
  payments?: string[];
  payWith?: string;
  /** The source's own label, used when the wording doesn't settle the category. */
  categoryHint?: string;
  validFrom?: string;
  validTill?: string;
  /** Conditions from the offer's own page. */
  terms?: string[];
  termsUnread?: boolean;
  /** City names as the source writes them. Empty or missing means everywhere. */
  cities?: string[];
  /** The merchant is one restaurant, and the offer only works there. */
  atVenue?: true;
  checkFirst?: string;
}

/** Other names sources use for the cities this site covers. */
const CITY_NAMES: Record<string, RegExp> = {
  hyderabad: /^(hyderabad|secunderabad)$/i,
  bengaluru: /^(bengaluru|bangalore)$/i,
};

const squash = (x: string) => x.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

/** Brands the sources misspell or abbreviate, by squashed name. */
const BRANDS: Record<string, string> = {
  abhibus: "AbhiBus",
  akbarvisa: "Akbar Travels",
  applereseller: "Apple resellers",
  chicago: "Chicago Pizza",
  easemytrip: "EaseMyTrip",
  giva: "GIVA",
  hp: "HP",
  igp: "IGP",
  intrcity: "IntrCity",
  iphoneforlife: "Apple",
  ixigo: "ixigo",
  liebehrr: "Liebherr",
  makemytrip: "MakeMyTrip",
  medibuddy: "MediBuddy",
  muscleblaze: "MuscleBlaze",
  paytmutlities: "Paytm",
  realme: "realme",
  samsung: "Samsung",
  samsungcd: "Samsung",
  shopperstop: "Shoppers Stop",
  swarvoski: "Swarovski",
  travelinstyle: "Insight Vacations",
  vivo: "vivo",
};

export const brandName = (name: string) => findMerchant(name) ?? BRANDS[squash(name)] ?? name;

export const tidy = (s: string | undefined | null) => (s ?? "").replace(/[\s\u00a0\u200b]+/g, " ").trim();

/** "us-pizza" → "U.S. Pizza" when the title spells it that way, otherwise "Us Pizza". */
export function nameFromSlug(slug: string, title: string): string {
  const want = squash(slug);
  const words = title.split(" ");
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j <= words.length; j++)
      if (squash(words.slice(i, j).join(" ")) === want) return words.slice(i, j).join(" ").replace(/[,.:]$/, "");
  return slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

const rupees = (x: string) => x.replace(/\b(?:inr|rs)\b\.?\s*(?=[\d₹])|\binr(?=\d)/gi, "₹").replace(/₹[₹\s]*(?=\d)/g, "₹");

export function toOffer(source: Source, raw: RawOffer, fetchedAt: string): Offer | undefined {
  const title = rupees(tidy(raw.title));
  const detail = rupees(tidy(raw.detail)) || undefined;
  if (title.length < 4) return undefined;
  const terms = raw.terms?.map((t) => rupees(tidy(t))).filter(Boolean);
  const text = [title, detail, ...(terms ?? [])].filter(Boolean).join(". ");
  const code = raw.code ?? readCode(text);
  const termsCode = terms && readCode(terms.join(". "));
  const payments = raw.payments ?? findPayments(text);
  const merchant = raw.atVenue ? tidy(raw.merchant) : raw.merchant ? brandName(raw.merchant) : (findMerchant(title) ?? findMerchant(text));
  if (!merchant) return undefined;
  if (raw.validFrom && raw.validFrom > todayInIndia(new Date(fetchedAt))) return undefined;

  let cities: string[] | undefined;
  if (raw.cities?.length) {
    cities = Object.keys(CITY_NAMES).filter((id) => raw.cities!.some((c) => CITY_NAMES[id].test(c)));
    if (!cities.length) return undefined;
  }
  const url = raw.url ?? source.url;

  // The headline states the offer; the small print only fills what the headline leaves out.
  const fromTitle = readDiscount(title);
  const fromText = readDiscount(text);
  let discount: Discount =
    fromTitle.percent !== undefined || fromTitle.flat !== undefined || fromTitle.cap !== undefined
      ? { ...fromTitle, cap: fromTitle.cap ?? fromText.cap, min: fromTitle.min ?? fromText.min }
      : { ...fromText, ...fromTitle };
  if (needsNewCard(title)) discount = {}; // Not money off this bill.

  return {
    id: createHash("sha1").update([source.id, url, merchant, title, code ?? ""].join("|")).digest("hex").slice(0, 12),
    sourceId: source.id,
    sourceName: source.name,
    url,
    title,
    detail: detail === title ? undefined : detail?.slice(0, 400),
    merchant,
    code,
    otherCode: termsCode !== code ? termsCode : undefined,
    payments,
    payWith: raw.payWith,
    category: raw.atVenue ? "Food & dining" : categoryOf(`${merchant} ${title}`, raw.categoryHint),
    atVenue: raw.atVenue,
    checkFirst: raw.checkFirst,
    cities: cities?.length === Object.keys(CITY_NAMES).length ? undefined : cities,
    discount,
    onlyOn: readOnlyOn(text),
    terms: terms?.length ? terms.slice(0, 8) : undefined,
    termsUnread: raw.termsUnread,
    validTill: raw.validTill ?? readExpiry(text),
    fetchedAt,
  };
}
