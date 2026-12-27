import { worksOn } from "./alerts";
import { canPay, PAYMENT_NAMES, rankFor, type Offer, type Ranked } from "./offers";
import { CITIES } from "./places";

/** Something several people can change. The latest change wins, so removals are kept as a mark. */
interface Shared {
  id: string;
  /** When it was last changed, in milliseconds. */
  at: number;
  gone?: true;
}

export interface Person extends Shared {
  name: string;
  /** What they pay with, as in "How you pay". */
  cards: string[];
}

export interface OutingPlace extends Shared {
  name: string;
  city?: string;
  url?: string;
  lat?: number;
  lng?: number;
}

/** A meal being planned with friends. It travels in the link they send each other. */
export interface Outing {
  id: string;
  name?: string;
  day?: string;
  bill?: number;
  /** When the name, day or bill last changed. */
  at: number;
  people: Person[];
  places: OutingPlace[];
}

export const MOST_PEOPLE = 20;
export const MOST_PLACES = 30;
export const MOST_BILL = 1_000_000;

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, "0")).join("");
export const newOuting = (): Outing => ({ id: newId(), at: 0, people: [], places: [] });
export const present = <T extends Shared>(items: T[]) => items.filter((i) => !i.gone);

/** Later than what's there, even if a friend's clock runs ahead. */
const later = (was = 0) => Math.max(Date.now(), was + 1);

/** Add, change or remove one person or place. */
export function put<T extends Shared>(items: T[], item: Omit<T, "at">): T[] {
  const had = items.find((i) => i.id === item.id);
  const next = { ...item, at: later(had?.at) } as T;
  return had ? items.map((i) => (i === had ? next : i)) : [...items, next];
}

export const setDetails = (o: Outing, change: Pick<Outing, "name" | "day" | "bill">): Outing => ({ ...o, ...change, at: later(o.at) });

function mergeItems<T extends Shared>(mine: T[], theirs: T[]): T[] {
  const newer = new Map(theirs.map((i) => [i.id, i]));
  const merged = mine.map((i) => {
    const other = newer.get(i.id);
    newer.delete(i.id);
    return other && other.at > i.at ? other : i;
  });
  return [...merged, ...newer.values()];
}

/** Bring together two copies of one outing, so it doesn't matter who adds themselves first. */
export function mergeOutings(mine: Outing, theirs: Outing): Outing {
  const { name, day, bill, at } = theirs.at > mine.at ? theirs : mine;
  return { id: mine.id, name, day, bill, at, people: mergeItems(mine.people, theirs.people), places: mergeItems(mine.places, theirs.places) };
}

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const number = (v: unknown, most: number) => (typeof v === "number" && Math.abs(v) <= most ? v : undefined);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isPayment = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 80 && PAYMENT_NAMES.some((n) => v === n || v.startsWith(`${n} `));

/** An outing from a link, which anyone could have made up, with anything unexpected dropped. */
export function cleanOuting(raw: unknown, now = Date.now()): Outing | undefined {
  if (!isObject(raw)) return undefined;
  const id = text(raw.id, 40);
  if (!id) return undefined;
  const at = (v: unknown) => Math.max(0, Math.min(number(v, Number.MAX_SAFE_INTEGER) ?? 0, now));
  const items = <T extends Shared>(v: unknown, most: number, read: (i: Record<string, unknown>, name: string) => Omit<T, keyof Shared>) =>
    (Array.isArray(v) ? v : []).filter(isObject).slice(0, most * 3).flatMap((i) => {
      const itemId = text(i.id, 600);
      const name = text(i.name, 200);
      return itemId && name ? [{ id: itemId, at: at(i.at), ...(i.gone === true && { gone: true as const }), ...read(i, name) } as T] : [];
    });
  const day = text(raw.day, 10);
  const bill = number(raw.bill, MOST_BILL);
  return {
    id,
    name: text(raw.name, 80),
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : undefined,
    bill: bill && bill > 0 ? Math.round(bill) : undefined,
    at: at(raw.at),
    people: items<Person>(raw.people, MOST_PEOPLE, (i, name) => ({
      name: name.slice(0, 40),
      cards: Array.isArray(i.cards) ? [...new Set(i.cards.filter(isPayment))].slice(0, 60) : [],
    })),
    places: items<OutingPlace>(raw.places, MOST_PLACES, (i, name) => ({
      name,
      city: CITIES.find((c) => c.id === i.city)?.id,
      url: typeof i.url === "string" && /^https?:\/\//i.test(i.url) ? i.url.slice(0, 600) : undefined,
      lat: number(i.lat, 90),
      lng: number(i.lng, 180),
    })),
  };
}

const BIGGEST = 200_000;

/** Squeezed small enough to send in a link. */
export async function pack(outing: Outing): Promise<string> {
  const stream = new Blob([JSON.stringify(outing)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The outing in a link, or undefined when it's broken or cut short. */
export async function unpack(packed: string): Promise<Outing | undefined> {
  try {
    const bytes = Uint8Array.from(atob(packed.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const decoder = new TextDecoder();
    let json = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      json += decoder.decode(value, { stream: true });
      if (json.length > BIGGEST) return undefined; // A small link can unpack into gigabytes.
    }
    return cleanOuting(JSON.parse(json));
  } catch {
    return undefined;
  }
}

/** Apps that take money off at restaurants that are on them. */
const TABLE_APPS = ["EazyDiner", "District", "Swiggy Dineout", "magicpin"];
export const appOffers = (offers: Offer[]) => offers.filter((o) => o.category === "Food & dining" && TABLE_APPS.includes(o.merchant));

export interface Payable extends Ranked {
  /** Who has a card for it. Everyone, when any payment works. */
  payers: Person[];
}

/** The offers a group can use on a day, best first, and who would pay. */
export function whoPays(offers: Offer[], people: Person[], bill: number | undefined, day: string): Payable[] {
  const payers = new Map(offers.map((o) => [o.id, people.filter((p) => canPay(o, p.cards))]));
  const usable = offers.filter((o) => worksOn(o, day) && payers.get(o.id)!.length);
  const ranked: Ranked[] = bill ? rankFor(bill, usable) : usable.map((offer) => ({ offer }));
  return ranked.map((r) => ({ ...r, payers: payers.get(r.offer.id)! }));
}

/** Whether an exact amount comes off, rather than "up to" one or nothing yet. */
export const isSure = ({ saving }: Ranked) => !!saving && saving.amount > 0 && !saving.atMost;

/** A percentage with no limit given, which the bank may still cap. */
export const mayBeCapped = ({ discount: { percent, cap } }: Offer) => percent !== undefined && !cap;

/** The biggest sure saving. When two are equal, one with its limits stated wins, then the earlier one. */
export function bestOf<T extends { row: Payable }>(options: T[]): T | undefined {
  return options.filter((o) => isSure(o.row)).sort((a, b) =>
    b.row.saving!.amount - a.row.saving!.amount || Number(mayBeCapped(a.row.offer)) - Number(mayBeCapped(b.row.offer)))[0];
}

/** "Asha, Ravi or Meera" */
export const orNames = (people: Pick<Person, "name">[]) => {
  const names = people.map((p) => p.name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : (names[0] ?? "");
};
