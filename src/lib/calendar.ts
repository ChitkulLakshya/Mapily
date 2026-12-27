import { span, toIcs, type CalendarEvent } from "../../shared/ics";
import type { Entry } from "./list";
import { lastDay, type Offer } from "./offers";
import { mapsUrl, type Place } from "./places";

const offerLine = (o: Offer) =>
  [o.title, o.payments.length && `Pay with ${o.payWith ?? o.payments.join(" or ")}`, o.code && `Code ${o.code}`, o.checkFirst, o.url].filter(Boolean).join("\n");

/** A planned visit, with the note and any offers that work that day. */
export function visitEvent(id: string, entry: Entry, place?: Place, offers: Offer[] = []): CalendarEvent {
  const name = place?.name ?? entry.name ?? "";
  const map = place ? mapsUrl(place) : entry.url;
  return {
    uid: `visit-${id}@mapily`,
    title: `Eat at ${name || "a saved place"}`,
    details: [entry.note, ...offers.map((o) => `Offer: ${offerLine(o)}`), map && `Map: ${map}`].filter(Boolean).join("\n\n"),
    location: place ? [place.name, place.address, place.area].filter(Boolean).join(", ") : name || undefined,
    day: entry.date!,
    time: entry.time,
    changed: entry.updated,
    // Two hours before, or 9 in the morning the day before.
    remind: entry.time ? 120 : 15 * 60,
  };
}

/** The last day an offer can be used, for those that say. */
export function endingEvent(o: Offer, places: Place[] = []): CalendarEvent | undefined {
  const day = lastDay(o);
  return day ? {
    uid: `offer-${o.id}@mapily`,
    title: `Last day: ${o.merchant} offer`,
    details: [offerLine(o), places.length && `On your list: ${placeNames(places)}`].filter(Boolean).join("\n\n"),
    day,
    changed: o.fetchedAt,
    remind: 15 * 60,
  } : undefined;
}

/** "KFC (Kondapur), KFC (Madhapur) and 2 more" */
export function placeNames(places: Place[], most = 3): string {
  const branch = (p: Place) => (p.area && places.some((x) => x !== p && x.name === p.name) ? `${p.name} (${p.area})` : p.name);
  const names = places.slice(0, most).map(branch).join(", ");
  return places.length > most ? `${names} and ${places.length - most} more` : names;
}

/** Opens Google Calendar with the event filled in, ready to save. */
export function googleLink(e: CalendarEvent): string {
  const query = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: span(e).join("/"), details: e.details, ctz: "Asia/Kolkata" });
  if (e.location) query.set("location", e.location);
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** Addresses of the calendar of offers about to end, for someone's cards. */
export function feedLinks(host: string, wallet: string[], city: string) {
  const query = new URLSearchParams({ city });
  if (wallet.length) query.set("pay", wallet.join(","));
  const path = `${host}/api/calendar?${query}`;
  return {
    web: `https://${path}`,
    app: `webcal://${path}`,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(`webcal://${path}`)}`,
  };
}

export function download(name: string, type: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export const downloadEvents = (events: CalendarEvent[], name: string) => download(`${name}.ics`, "text/calendar", toIcs(events));
