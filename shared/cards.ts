import { needsNewCard, type Offer } from "./offer.js";

const KINDS = ["credit", "debit", "net banking"] as const;
const NETWORKS = ["Visa", "Mastercard", "RuPay", "American Express"];

/** What is known about a card. Anything left out is unknown, or doesn't matter. */
interface Card {
  kind?: (typeof KINDS)[number];
  network?: string;
  /** A card with its own offers, e.g. "Taj". */
  name?: string;
}

/** "Axis Bank RuPay credit or debit card" → a RuPay credit card and a RuPay debit card. */
function readCards(text: string, bank: string): Card[] {
  const rest = text.replace(bank, "");
  const network = NETWORKS.find((n) => rest.includes(n));
  const name = rest.replace(network ?? "", "").replace(/\b(credit|debit|cards?|emi|net banking|or)\b|,/gi, "").trim() || undefined;
  const kinds = KINDS.filter((k) => rest.toLowerCase().includes(k));
  return kinds.length ? kinds.map((kind) => (kind === "net banking" ? { kind } : { kind, network, name })) : [{ network, name }];
}

const needs = (o: Offer, bank: string) => readCards(o.payWith ?? bank, bank);

/** The cards someone picked for one bank, as stored in their wallet. */
export const cardsOf = (bank: string, wallet: string[]) => wallet.filter((w) => w.startsWith(`${bank} `));

/** Whether any of someone's cards from a bank works for an offer. Until they say which they have, all might. */
export function cardFits(o: Offer, bank: string, wallet: string[]): boolean {
  const mine = cardsOf(bank, wallet).flatMap((w) => readCards(w, bank));
  if (!mine.length) return true;
  return needs(o, bank).some((need) =>
    mine.some(
      (card) =>
        (!need.kind || need.kind === card.kind) &&
        (!need.network || !card.network || need.network === card.network) &&
        (!need.name || need.name === card.name),
    ),
  );
}

/** The cards worth asking about for a bank: only the differences its offers care about. */
export function cardChoices(bank: string, offers: Offer[], wallet: string[]): string[] {
  const asked = offers.filter((o) => o.payments.includes(bank)).flatMap((o) => needs(o, bank));
  const byNetwork = asked.some((c) => c.network);
  const amex = asked.some((c) => c.network === "American Express");
  const found = KINDS.filter((kind) => asked.some((c) => c.kind === kind)).flatMap((kind) => {
    if (kind === "net banking") return [`${bank} net banking`];
    if (!byNetwork) return [`${bank} ${kind} card`];
    return NETWORKS.filter((n) => n !== "American Express" || (amex && kind === "credit")).map((n) => `${bank} ${n} ${kind} card`);
  });
  const named = asked.filter((c) => c.name).map((c) => `${bank} ${c.name} ${c.kind ?? "credit"} card`);
  const all = [...new Set([...found, ...named, ...cardsOf(bank, wallet)])];
  return all.length > 1 ? all : [];
}

/** Offers open to everyone always count; the rest need a payment method, and the right card, that the person has. */
export const canPay = (o: Offer, wallet: string[]) =>
  !needsNewCard(o.title) &&
  (!o.payments.length ||
    o.payments.some((p) => wallet.includes(p) && cardFits(o, p, wallet)) ||
    (o.payments.includes("Any UPI") && wallet.some((p) => ["PhonePe", "Google Pay", "CRED", "Paytm", "Amazon Pay"].includes(p))));
