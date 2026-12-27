import { canPay } from "../../shared/cards.js";
import { toIcs, type CalendarEvent } from "../../shared/ics.js";
import { isCurrent, lastDay, runsIn, todayInIndia, type Offer, type OffersResponse } from "../../shared/offer.js";
import { loadSaved } from "./handler.js";

const line = (o: Offer) =>
  [`${o.merchant}: ${o.title}`, o.payments.length && `Pay with ${o.payWith ?? o.payments.join(" or ")}`, o.code && `Code ${o.code}`, o.url]
    .filter(Boolean)
    .join("\n");

/** One event for each day that food offers can last be used, for someone's cards. */
export function endingEvents(offers: Offer[], wallet: string[], city: string | undefined, today = todayInIndia()): CalendarEvent[] {
  const byDay = new Map<string, Offer[]>();
  for (const o of offers) {
    const day = lastDay(o);
    if (!day || day < today || !isCurrent(o, today) || o.category !== "Food & dining") continue;
    if (city ? !runsIn(o, city) : o.cities) continue;
    if (!canPay(o, wallet.length ? wallet : o.payments)) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), o]);
  }
  return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => {
    const names = [...new Set(list.map((o) => o.merchant))];
    return {
      uid: `ending-${day}@mapily`,
      title: `Last day: ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}`,
      details: `${list.map(line).join("\n\n")}\n\nCheck the terms before you pay.`,
      day,
      changed: list.map((o) => o.fetchedAt).sort().at(-1)!,
    };
  });
}

/** The same answer the site gets, so subscribed calendars don't make us read the banks' pages again. */
async function currentOffers(): Promise<OffersResponse | undefined> {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (host) {
    try {
      const res = await fetch(`https://${host}/api/offers`, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.json();
    } catch (err) {
      console.warn("calendar: offers unavailable, using the saved copy", err);
    }
  }
  return loadSaved();
}

/** A calendar to subscribe to: /api/calendar?pay=Axis Bank,HSBC&city=hyderabad */
export async function calendarResponse(url: string): Promise<Response> {
  const { searchParams } = new URL(url, "http://localhost");
  const wallet = (searchParams.get("pay") ?? "").slice(0, 2000).split(",").filter(Boolean);
  const data = await currentOffers();
  // An empty calendar would wipe what someone already has, so say it failed instead.
  if (!data) return new Response("Offers can't be read right now.", { status: 503, headers: { "retry-after": "600" } });
  return new Response(toIcs(endingEvents(data.offers, wallet, searchParams.get("city") ?? undefined), "Food offers ending"), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="mapily-offers.ics"',
      "cache-control": "public, max-age=300",
      "vercel-cdn-cache-control": "max-age=3600",
    },
  });
}
