import type { Place } from "./places";

export type Status = "want" | "been";

/** One place on someone's list. Kept whole, so it still makes sense if the place leaves our map. */
export interface Entry {
  name: string;
  status: Status;
  /** City id, when it's in one this site covers. */
  city?: string;
  /** Google Maps page, for places brought in that aren't on our map. */
  url?: string;
  lat?: number;
  lng?: number;
  note?: string;
  /** Day they plan to go, or went, as YYYY-MM-DD. */
  date?: string;
  /** Time on that day, as HH:MM. */
  time?: string;
  /** When it was added and last changed, as ISO times. */
  added: string;
  updated: string;
}

/** By place id, or by Google Maps link for places that aren't on our map. */
export type List = Record<string, Entry>;

export const NOTE_LIMIT = 500;

export const newEntry = (p: Place, city: string, now = new Date().toISOString()): Entry => ({
  name: p.name, city, status: "want", lat: p.lat, lng: p.lng, added: now, updated: now,
});

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || undefined : undefined);
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const matching = (v: unknown, re: RegExp) => (typeof v === "string" && re.test(v) ? v : undefined);

const day = (v: unknown) => {
  const d = matching(v, /^\d{4}-\d{2}-\d{2}$/);
  return d && !Number.isNaN(Date.parse(d)) ? d : undefined;
};

/** A list read from a file, with anything unexpected dropped. A file can come from anyone, so links must be web links. */
export function cleanList(raw: unknown, now = new Date().toISOString()): List {
  const list: List = {};
  if (!raw || typeof raw !== "object") return list;
  for (const [id, e] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!e || typeof e !== "object") continue;
    list[id] = {
      name: text(e.name, 200) ?? "",
      status: e.status === "been" ? "been" : "want",
      city: text(e.city, 40),
      url: matching(e.url, /^https?:\/\//i),
      lat: number(e.lat),
      lng: number(e.lng),
      note: text(e.note, NOTE_LIMIT),
      date: day(e.date),
      time: day(e.date) && matching(e.time, /^([01]\d|2[0-3]):[0-5]\d$/),
      added: matching(e.added, /^\d{4}-\d{2}-\d{2}T/) ?? now,
      updated: matching(e.updated, /^\d{4}-\d{2}-\d{2}T/) ?? now,
    };
  }
  return list;
}

/** Add to a list without changing what's there, except to fill in a missing note or date. */
export function mergeLists(mine: List, extra: List): List {
  const merged = { ...mine };
  for (const [id, e] of Object.entries(extra)) {
    const had = mine[id];
    merged[id] = had ? { ...had, note: had.note ?? e.note, ...(!had.date && { date: e.date, time: e.time }) } : e;
  }
  return merged;
}

/** Planned visits first, soonest at the top, then places with no date, then places been to, latest first. */
export function byPlan([, a]: [string, Entry], [, b]: [string, Entry]): number {
  if (a.status !== b.status) return a.status === "want" ? -1 : 1;
  if (a.date !== b.date) {
    if (!a.date || !b.date) return a.date ? -1 : 1;
    return a.date.localeCompare(b.date) * (a.status === "want" ? 1 : -1);
  }
  const [x, y] = [a.time ?? "", b.time ?? ""];
  if (x !== y) return x.localeCompare(y) * (a.status === "want" ? 1 : -1);
  return b.added.localeCompare(a.added);
}

const dayFormat = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" });
export const showDay = (date: string) => dayFormat.format(new Date(date));
/** "Sat, 2 Jan, 2027 at 8:00 pm" */
export const showWhen = ({ date, time }: Entry) =>
  date ? showDay(date) + (time ? ` at ${timeFormat.format(new Date(`${date}T${time}:00Z`))}` : "") : "";

export const backupOf = (list: List) => JSON.stringify({ app: "mapily", version: 1, list }, null, 1);
