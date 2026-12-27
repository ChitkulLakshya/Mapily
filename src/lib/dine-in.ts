import { brandOfPlace, needsNewCard, type Offer } from "./offers";
import type { Place } from "./places";

/** Words two listings of one restaurant often disagree on. */
const PLAIN = new Set("the and a restaurant restaurants resto bar pub kitchen cafe hotel lounge hyderabad secunderabad bangalore bengaluru".split(" "));

/** "The Fisherman's Wharf, Hyderabad" and "Fishermans Wharf" are both "fishermans wharf". */
export function coreName(name: string): string {
  const head = name.split(/\s*[|@,(]\s*|\s+[-–]\s+/)[0];
  const words = head.normalize("NFKD").replace(/[\u0300-\u036f'’.]/g, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const core = words.filter((w) => !PLAIN.has(w));
  return (core.length ? core : words).join(" ");
}

/**
 * Which place each named-restaurant offer is for, by place id. When a name has several branches
 * and the bank doesn't say which, none is matched: a wrong one costs someone a trip.
 */
export function placesWithDineIn(offers: Offer[], places: Place[]): Map<string, Offer[]> {
  const byName = new Map<string, Place[]>();
  for (const p of places) {
    const name = coreName(p.name);
    const same = byName.get(name);
    if (same) same.push(p);
    else byName.set(name, [p]);
  }
  const found = new Map<string, Offer[]>();
  for (const o of offers.filter((o) => o.atVenue)) {
    const [only, ...others] = byName.get(coreName(o.merchant)) ?? [];
    if (only && !others.length) found.set(only.id, [...(found.get(only.id) ?? []), o]);
  }
  return found;
}

/** Looks up the offers a place has: ones for its brand, and ones for it by name. */
export function offersByPlace(offers: Offer[], places: Place[]): (p: Place) => Offer[] {
  const open = offers.filter((o) => !needsNewCard(o.title));
  const dineIn = placesWithDineIn(open, places);
  const byBrand = new Map<string, Offer[]>();
  for (const o of open) byBrand.set(o.merchant, [...(byBrand.get(o.merchant) ?? []), o]);
  return (p) => byBrand.get(brandOfPlace(p.name) ?? "") ?? dineIn.get(p.id) ?? [];
}
