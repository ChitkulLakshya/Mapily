import { useQuery } from "@tanstack/react-query";
import { isCurrent, savingOn, type Offer, type OffersResponse, type Saving } from "../../shared/offer";

export * from "../../shared/offer";

async function loadOffers(): Promise<OffersResponse> {
  for (const url of ["/api/offers", "/data/offers.json"]) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data: OffersResponse = await res.json();
      const offers = data.offers.filter((o) => isCurrent(o));
      if (url === "/api/offers") return { ...data, offers };
      const sources = data.sources.map((s) => {
        const count = offers.filter((o) => o.sourceId === s.id).length;
        return { ...s, count, state: count ? ("saved" as const) : ("down" as const) };
      });
      return { ...data, offers, sources };
    } catch {
      // Try the saved copy.
    }
  }
  throw new Error("Offers could not be loaded");
}

export const useOffers = () =>
  useQuery({ queryKey: ["offers"], queryFn: loadOffers, staleTime: 10 * 60_000, refetchInterval: 30 * 60_000 });

/** Whether an offer runs in a city. Most run everywhere. */
export const runsIn = (o: Offer, city: string) => !o.cities || o.cities.includes(city);

/** Offers open to everyone always count; the rest need a payment method the person has. */
export const canPay = (o: Offer, wallet: string[]) =>
  !o.payments.length ||
  o.payments.some((p) => wallet.includes(p)) ||
  (o.payments.includes("Any UPI") && wallet.some((p) => ["PhonePe", "Google Pay", "CRED", "Paytm", "Amazon Pay"].includes(p)));

export interface Ranked {
  offer: Offer;
  saving?: Saving;
}

/** Sure savings first, then "up to" ones, then offers that need a bigger bill, then ones with no figure. */
export function rankFor(bill: number, offers: Offer[]): Ranked[] {
  const score = (s?: Saving) => (!s ? -2e9 : s.short ? -1e9 - s.short : s.atMost ? s.amount - 1e9 : s.amount);
  return offers
    .map((offer) => ({ offer, saving: offer.termsUnread ? undefined : savingOn(bill, offer.discount) }))
    .sort((a, b) => score(b.saving) - score(a.saving));
}

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const isCashback = (o: Offer) => /cash\s?back/i.test(o.title);

export function headline(offer: Offer): { big: string; small: string } {
  const d = offer.discount;
  const off = isCashback(offer) ? "cashback" : "off";
  if (d.percent !== undefined) return { big: `${d.percent}%`, small: d.upTo ? `${off}, at most` : d.cap ? `${off}, up to ${inr(d.cap)}` : off };
  if (d.flat !== undefined) return { big: inr(d.flat), small: off };
  if (d.cap !== undefined) return { big: inr(d.cap), small: `${off}, at most` };
  if (/buy (1|one)[\s-]get[\s-](1|one)/i.test(offer.title)) return { big: "1+1", small: "buy one, get one" };
  if (/\bfree\b/i.test(offer.title)) return { big: "Free", small: "with your order" };
  return { big: "Deal", small: "see terms" };
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
}
