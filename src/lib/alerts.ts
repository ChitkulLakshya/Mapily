import { offersByPlace } from "./dine-in";
import { byPlan, type Entry, type List } from "./list";
import { canPay, daysLeft, isCurrent, lastDay, runsIn, runsOn, type Offer } from "./offers";
import type { Place } from "./places";

export interface Visit {
  id: string;
  entry: Entry;
  place?: Place;
  /** Offers they can use there on that day. */
  offers: Offer[];
  /** Offers there that don't work that day, when none do. */
  missed: Offer[];
}

export interface ListOffer {
  offer: Offer;
  /** Places on the list where it works. */
  places: Place[];
  fresh: boolean;
}

/** How far ahead a planned visit is worth showing. */
const AHEAD_DAYS = 14;
const DAY = 86_400_000;

export const worksOn = (o: Offer, day: string) => isCurrent(o, day) && runsOn(o, day);

/**
 * What to tell someone about their list: visits coming up, and offers they can use at places on it.
 * `seen` holds the offers they were shown before, or nothing on a first visit, when none counts as new.
 */
export function alertsFor(
  list: List, cities: { city: string; places: Place[] }[], offers: Offer[], wallet: string[], today: string, seen?: string[],
) {
  const usable = offers.filter((o) => canPay(o, wallet.length ? wallet : o.payments));
  const placeOf = new Map<string, Place>();
  const at = new Map<string, Offer[]>();
  for (const { city, places } of cities) {
    const find = offersByPlace(usable.filter((o) => runsIn(o, city)), places);
    for (const p of places) {
      if (!list[p.id]) continue;
      placeOf.set(p.id, p);
      at.set(p.id, find(p));
    }
  }

  const until = new Date(Date.parse(today) + AHEAD_DAYS * DAY).toISOString().slice(0, 10);
  const visits: Visit[] = Object.entries(list)
    .filter(([, e]) => e.status === "want" && e.date && e.date >= today && e.date <= until)
    .sort(byPlan)
    .map(([id, entry]) => {
      const here = at.get(id) ?? [];
      const works = here.filter((o) => worksOn(o, entry.date!));
      return { id, entry, place: placeOf.get(id), offers: works, missed: works.length ? [] : here };
    });

  const byOffer = new Map<string, ListOffer>();
  for (const [id, found] of at)
    for (const offer of found) {
      const row = byOffer.get(offer.id) ?? { offer, places: [], fresh: !!seen && !seen.includes(offer.id) };
      row.places.push(placeOf.get(id)!);
      byOffer.set(offer.id, row);
    }
  const left = ({ offer }: ListOffer) => daysLeft(offer, today) ?? Infinity;
  const running = [...byOffer.values()].sort((a, b) => Number(b.fresh) - Number(a.fresh) || (left(a) === left(b) ? 0 : left(a) - left(b)));
  return { visits, running, placesWithOffers: [...at.values()].filter((o) => o.length).length };
}

/** Why an offer doesn't work on the day someone planned. */
export function whyNot(o: Offer, day: string, show: (day: string) => string): string {
  if (!isCurrent(o, day)) return `ends ${show(lastDay(o)!)}, before you go`;
  return "doesn't run on that day of the week";
}
