export interface Discount {
  percent?: number;
  flat?: number;
  /** Most the offer can take off, in rupees. */
  cap?: number;
  /** Smallest bill the offer works on, in rupees. */
  min?: number;
  /** The percentage is a best case ("up to 50% off"), so no exact saving can be worked out. */
  upTo?: boolean;
  /** It comes off one part of the bill, such as jewellery making charges, so no saving can be worked out. */
  partOnly?: boolean;
}

export const CATEGORIES = ["Food & dining", "Groceries", "Shopping", "Electronics", "Travel", "Entertainment", "Health", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Offer {
  id: string;
  sourceId: string;
  sourceName: string;
  /** Page the offer was read from, so anyone can check it. */
  url: string;
  title: string;
  detail?: string;
  merchant: string;
  code?: string;
  /** A second code, when the source's list and its offer page disagree. */
  otherCode?: string;
  /** Banks, networks or apps you must pay with. Empty means any payment works. */
  payments: string[];
  /** Exactly which card the source asks for, e.g. "Axis Bank RuPay credit card". */
  payWith?: string;
  category: Category;
  /** Cities it runs in, as this site's city ids. Left out when it runs everywhere. */
  cities?: string[];
  /** The merchant is one restaurant, and the offer only works there. */
  atVenue?: true;
  /** What to do before relying on it, when the source leaves things to be asked. */
  checkFirst?: string;
  discount: Discount;
  /** Weekday it is limited to, e.g. "Saturdays". */
  onlyOn?: string;
  /** Conditions from the offer's own page, in the source's words. */
  terms?: string[];
  /** The offer's own page could not be read, so limits may be missing here. */
  termsUnread?: boolean;
  /** Last valid day in India, as YYYY-MM-DD. */
  validTill?: string;
  fetchedAt: string;
}

export interface SourceStatus {
  id: string;
  name: string;
  url: string;
  state: "live" | "saved" | "down";
  count: number;
  /** When the offers shown for this source were read. */
  checkedAt?: string;
}

export interface OffersResponse {
  generatedAt: string;
  offers: Offer[];
  sources: SourceStatus[];
}

const PAYMENTS: [string, RegExp][] = [
  ["HDFC Bank", /\bhdfc\b/i],
  ["ICICI Bank", /\bicici\b/i],
  ["SBI Card", /\bsbi\b|state bank/i],
  ["Axis Bank", /\baxis\b/i],
  ["Kotak", /\bkotak\b/i],
  ["HSBC", /\bhsbc\b/i],
  ["IDFC FIRST", /\bidfc\b/i],
  ["IndusInd", /\bindusind\b/i],
  ["YES Bank", /\byes bank\b/i],
  ["RBL Bank", /\brbl\b/i],
  ["AU Bank", /\bau (?:small finance )?bank\b/i],
  ["Federal Bank", /\bfederal bank\b/i],
  ["Bank of Baroda", /\bbank of baroda\b|\bbobcard\b/i],
  ["Canara Bank", /\bcanara\b/i],
  ["PNB", /\bpnb\b|punjab national/i],
  ["American Express", /\bamex\b|american express/i],
  ["RuPay", /\brupay\b/i],
  ["MobiKwik", /\bmobikwik\b/i],
  ["Paytm", /\bpaytm\b/i],
  ["PhonePe", /\bphonepe\b/i],
  ["Google Pay", /\bgoogle pay\b|\bgpay\b/i],
  ["Amazon Pay", /\bamazon pay\b/i],
  ["CRED", /\bCRED\b/],
  ["Any UPI", /\bupi\b/i],
];

/** Everything someone can say they pay with. */
export const PAYMENT_NAMES = PAYMENTS.map(([name]) => name);

const MERCHANTS: [string, RegExp][] = [
  ["Swiggy Instamart", /\binstamart\b/i],
  ["Swiggy Dineout", /\bdineout\b/i],
  ["Swiggy", /\bswiggy\b/i],
  ["District", /\bdistrict\b/i],
  ["Zomato", /\bzomato\b/i],
  ["EazyDiner", /\beazy\s?diner\b/i],
  ["magicpin", /\bmagicpin\b/i],
  ["EatSure", /\beat\s?sure\b/i],
  ["Domino's", /\bdomino['’]?s?\b/i],
  ["Pizza Hut", /\bpizza\s?hut\b/i],
  ["U.S. Pizza", /\bu\.?\s?s\.? pizza\b/i],
  ["Chicago Pizza", /\bchicago pizza\b/i],
  ["KFC", /\bkfc\b/i],
  ["McDonald's", /\bmc\s?donald['’]?s?\b|\bmcdelivery\b/i],
  ["Burger King", /\bburger king\b/i],
  ["Subway", /\bsubway\b/i],
  ["Starbucks", /\bstarbucks\b/i],
  ["Taco Bell", /\btaco bell\b/i],
  ["Baskin Robbins", /\bbaskin[\s-]?robbins\b/i],
  ["Barbeque Nation", /\bbarbeque nation\b/i],
  ["Behrouz Biryani", /\bbehrouz\b/i],
  ["Faasos", /\bfaasos\b/i],
  ["Oven Story", /\boven\s?story\b/i],
  ["Cafe Coffee Day", /\bcaf[eé] coffee day\b/i],
  ["Blue Tokai", /\bblue tokai\b/i],
  ["Haldiram's", /\bhaldiram/i],
  ["Wow! Momo", /\bwow!? ?momos?\b/i],
];

export function findPayments(text: string): string[] {
  const found = PAYMENTS.filter(([, re]) => re.test(text)).map(([name]) => name);
  // "RuPay credit card on UPI" and "pay with PhonePe UPI" name the specific app; the generic tag adds nothing.
  return found.length > 1 ? found.filter((n) => n !== "Any UPI") : found;
}

export function findMerchant(text: string): string | undefined {
  return MERCHANTS.find(([, re]) => re.test(text))?.[0];
}

const CATEGORY_RULES: [Category, RegExp][] = [
  ["Other", /\b(tax|itr|cleartax|taxbuddy)\b/i],
  ["Groceries", /\b(grocer\w*|zepto|blinkit|instamart|bigbasket|spencers?|lulu|dept-stores\S*|supermarket|apnamart)\b/i],
  ["Food & dining", /\b(food|dining|dine|restaurants?|pizza|burgers?|biryani|cafes?|coffee|meals?|buffet|ice[\s-]?cream|bakery|cakes?|sweets)\b/i],
  ["Entertainment", /\b(movies?|cinemas?|pvr|inox|bookmyshow|sony ?liv|spotify|lionsgate|entertainment|streaming|journal)\b/i],
  ["Travel", /\b(travel\S*|flights?|hotels?|bus|holiday|goibibo|makemytrip|yatra|cleartrip|klook|abhibus|intrcity)\b/i],
  ["Health", /\b(health\w*|medicines?|pharmacy|netmeds|apollo|medibuddy|spa|salon|wellness)\b/i],
  ["Electronics", /\b(electronics\S*|mobiles?|laptops?|iphone|apple|dyson|vijay sales|motorola|vivo|oppo|realme|noise)\b/i],
  ["Shopping", /\b(shopping|fashion\S*|mall\S*|jewel\w*|marketplace|online-marketplace|lifestyle|nykaa|myntra|amazon|flipkart|tata cliq|giva)\b/i],
];

/** Brand and wording decide first; the source's own label settles the rest. */
export function categoryOf(text: string, hint = ""): Category {
  const merchant = findMerchant(text);
  const byText = CATEGORY_RULES.find(([, re]) => re.test(text))?.[0];
  if (byText === "Groceries") return byText;
  // Swiggy also sells phones on EMI; that is not a meal.
  if (merchant) return /\bemi orders?\b/i.test(text) ? "Shopping" : "Food & dining";
  return byText ?? CATEGORY_RULES.find(([, re]) => re.test(hint))?.[0] ?? "Other";
}

const RS = String.raw`(?:rs\.?|₹|inr)\s*`;
const NUM = String.raw`(\d[\d,]*)`;
const num = (s: string) => Number(s.replace(/,/g, ""));

const MIN_BILL = [
  new RegExp(String.raw`min(?:imum|\.)?\s*(?:order|cart|bill|billing|transaction|txn|purchase|shopping|spends?|booking)?\s*(?:value|amount|size)?\s*(?:of|is|:|-)?\s*(?:${RS})${NUM}`, "i"),
  new RegExp(String.raw`(?:orders?|bills?|spends?|transactions?|purchases?|cart(?: value)?)\s*(?:value\s*)?(?:of|above|over|worth|from)\s*(?:${RS})${NUM}`, "i"),
  new RegExp(String.raw`\b(?:above|over)\s*(?:${RS})${NUM}`, "i"),
  new RegExp(String.raw`(?:${RS})${NUM}\s*(?:or more|and above|& above)`, "i"),
];
const CAP = new RegExp(String.raw`(?:up(?:\s?to)?|max(?:imum|\.)?(?:\s*(?:discount|cashback|savings?))?(?:\s*(?:of|is|:))?|capped at)\s*(?:${RS})${NUM}`, "i");
/** "Up to 6,000 Instant Discount", with the rupee sign forgotten. */
const BARE_CAP = /up\s?to\s*(\d[\d,]{2,})\s*(?:instant\s*)?(?:off|discount|cashback)/i;
const FLAT = [
  new RegExp(String.raw`(?:discount|cashback)\s*of\s*(?:${RS})${NUM}`, "i"),
  new RegExp(String.raw`(?:${RS})${NUM}\s*(?:/-\s*)?(?:instant\s*|flat\s*)?(?:off|discount|cashback|savings?)`, "i"),
  new RegExp(String.raw`(?:flat|save|get)\s*(?:${RS})${NUM}`, "i"),
];

export function readDiscount(text: string): Discount {
  const d: Discount = {};
  // "at 75% of the price" is what you pay, not what you save.
  const pct = text.match(/(\d{1,3}(?:\.\d+)?)\s*%(?!\s*of the price)/);
  if (pct && Number(pct[1]) > 0 && Number(pct[1]) <= 100) {
    d.percent = Number(pct[1]);
    // "10% / Flat discount" varies by product, so 10% is no promise either.
    if (/up\s?to\s*$/i.test(text.slice(0, pct.index)) || /\/\s*flat\b/i.test(text)) d.upTo = true;
  }

  if (/\b(?:making|convenience|delivery|processing) (?:charges?|fees?)\b/i.test(text)) d.partOnly = true;

  const cap = text.match(CAP) ?? text.match(BARE_CAP);
  if (cap) d.cap = num(cap[1]);

  for (const re of MIN_BILL) {
    const m = text.match(re);
    if (m) {
      d.min = num(m[1]);
      break;
    }
  }

  if (d.percent === undefined) {
    // "up to ₹100 off" is a ceiling, not a promise, so it must not count as flat.
    const rest = cap ? text.replace(cap[0], " ") : text;
    for (const re of FLAT) {
      const m = rest.match(re);
      if (m && num(m[1]) !== d.min) {
        d.flat = num(m[1]);
        break;
      }
    }
  }
  return d;
}

export function readCode(text: string): string | undefined {
  const m = text.match(/(?:code|coupon)\s*(?:(?:for|to avail) this offer\s*)?(?:is\s*)?[:\-–]?\s*["'“‘]?([A-Z][A-Z0-9]{3,17})\b/);
  return m && !/^(CODE|COUPON|OFFER|VALID|TERMS|ONLY|HERE|HDFC|ICICI|SWIGGY|ZOMATO)$/.test(m[1]) ? m[1] : undefined;
}

export function readOnlyOn(text: string): string | undefined {
  const day = text.match(/\bonly on ((?:mon|tues|wednes|thurs|fri|satur|sun)day)s?\b/i)?.[1];
  return day && `${day[0].toUpperCase()}${day.slice(1).toLowerCase()}s`;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function toDay(d: string, m: string, y: string): string | undefined {
  const month = /^\d+$/.test(m) ? Number(m) : MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1;
  const year = y.length === 2 ? 2000 + Number(y) : Number(y);
  const date = new Date(Date.UTC(year, month - 1, Number(d)));
  if (month < 1 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(d)) return undefined;
  return date.toISOString().slice(0, 10);
}

const MONTH = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*`;
const DATES: [RegExp, (m: RegExpMatchArray) => string | undefined][] = [
  [new RegExp(String.raw`(\d{1,2})\s*(?:st|nd|rd|th)?[\s\-./]*${MONTH}[\s\-.,/'’]*(\d{4}|\d{2})\b`, "i"), (m) => toDay(m[1], m[2], m[3])],
  [new RegExp(String.raw`${MONTH}\.?\s*(\d{1,2})(?:st|nd|rd|th)?[\s,'’]+(\d{4})\b`, "i"), (m) => toDay(m[2], m[1], m[3])],
  [/(\d{4})-(\d{2})-(\d{2})/, (m) => toDay(m[3], m[2], m[1])],
  [/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/, (m) => toDay(m[1], m[2], m[3])],
];

/** First date in the text, as YYYY-MM-DD. Numeric dates are read day first, as in India. */
export function readDate(text: string): string | undefined {
  for (const [re, make] of DATES) {
    const m = text.match(re);
    if (m) return make(m);
  }
}

export function readExpiry(text: string): string | undefined {
  // The last date named wins: "valid from 1 Dec 2026 till 31 Dec 2026", "1 Dec 2026 - 31 Dec 2026".
  const cue = /(?:valid(?:ity)?|till|until|expir\w*|ends?|last date)/gi;
  let latest: string | undefined;
  for (const m of text.matchAll(cue)) {
    const near = text.slice(m.index, m.index + 90);
    for (const part of near.split(/\bto\b|\btill\b|\buntil\b|\s[-–]\s/i)) {
      const day = readDate(part);
      if (day && (!latest || day > latest)) latest = day;
    }
  }
  return latest;
}

/** A welcome gift for taking out a new card, which is no use to someone who already has it. */
export const needsNewCard = (title: string) => /\bapply for an? .*\bcard\b/i.test(title);

/** Today's date in India. */
export const todayInIndia = (now = new Date()) => new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export const isCurrent = (o: Offer, today = todayInIndia()) => !o.validTill || o.validTill >= today;

/** Whether an offer runs in a city. Most run everywhere. */
export const runsIn = (o: Offer, city: string) => !o.cities || o.cities.includes(city);

const WEEKDAY = "(mon|tues|wednes|thurs|fri|satur|sun)day";
const WEEKDAYS = ["sun", "mon", "tues", "wednes", "thurs", "fri", "satur"];
const DAY_RANGE = new RegExp(String.raw`\b${WEEKDAY}s?\s*(?:to|till|-|–)\s*${WEEKDAY}s?\b`, "i");

/** Whether an offer works on that day of the week: "Saturdays", or "from Monday to Saturday" in its wording. */
export function runsOn(o: Offer, day: string): boolean {
  const at = (name: string) => WEEKDAYS.indexOf(name.toLowerCase());
  const weekday = new Date(day).getUTCDay();
  if (o.onlyOn) return at(o.onlyOn.replace(/days?$/i, "")) === weekday;
  const range = `${o.title} ${o.detail ?? ""}`.match(DAY_RANGE);
  if (!range) return true;
  const [from, to] = [at(range[1]), at(range[2])];
  return from <= to ? weekday >= from && weekday <= to : weekday >= from || weekday <= to;
}

/** The last day an offer can really be used: a Saturday offer that ends on a Wednesday is over by then. */
export function lastDay(o: Offer): string | undefined {
  if (!o.validTill) return undefined;
  for (let i = 0; i < 7; i++) {
    const day = new Date(Date.parse(o.validTill) - i * 86_400_000).toISOString().slice(0, 10);
    if (runsOn(o, day)) return day;
  }
}

export function daysLeft(o: Offer, today = todayInIndia()): number | undefined {
  return o.validTill ? Math.round((Date.parse(o.validTill) - Date.parse(today)) / 86_400_000) : undefined;
}

export interface Saving {
  amount: number;
  /** Rupees to add to the bill before the offer applies. */
  short: number;
  /** The offer only promises "up to" this much. */
  atMost?: boolean;
}

/** What an offer takes off a bill, or undefined when its terms give no figure to work with. */
export function savingOn(bill: number, { percent, flat, cap, min, upTo, partOnly }: Discount): Saving | undefined {
  // "Up to ₹150 off on ₹600 or more" is worth showing as a ceiling. Without the minimum it could mean anything.
  const ceiling = percent === undefined && flat === undefined && cap !== undefined && min !== undefined;
  if (upTo || partOnly || (percent === undefined && flat === undefined && !ceiling)) return undefined;
  if (min && bill < min) return { amount: 0, short: min - bill };
  if (ceiling) return { amount: Math.min(cap, bill), short: 0, atMost: true };
  const raw = percent !== undefined ? (bill * percent) / 100 : flat!;
  return { amount: Math.floor(Math.min(raw, cap ?? Infinity, bill)), short: 0 };
}
