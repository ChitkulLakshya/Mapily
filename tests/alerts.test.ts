import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarResponse, endingEvents } from "../server/offers/calendar";
import { span, toIcs } from "../shared/ics";
import { alertsFor, whyNot } from "../src/lib/alerts";
import { endingEvent, feedLinks, googleLink, placeNames, visitEvent } from "../src/lib/calendar";
import { cleanList, showWhen, type Entry } from "../src/lib/list";
import { lastDay, runsOn, type Offer } from "../src/lib/offers";
import type { Place } from "../src/lib/places";

const NOW = "2026-12-27T10:00:00.000Z";
const TODAY = "2026-12-27"; // A Sunday.
const offer = (id: string, more: Partial<Offer> = {}): Offer => ({
  id, sourceId: "t", sourceName: "T", url: "https://bank.test", title: "10% off", merchant: "KFC", payments: ["Axis Bank"],
  category: "Food & dining", discount: { percent: 10 }, fetchedAt: NOW, ...more,
});
const place = (id: string, name: string, area?: string): Place => ({ id, name, area, lat: 17.4, lng: 78.4, category: "Restaurants", kind: "restaurant", confidence: 1 });
const entry = (more: Partial<Entry> = {}): Entry => ({ name: "KFC", status: "want", city: "hyderabad", added: NOW, updated: NOW, ...more });

describe("days an offer works", () => {
  it("reads single weekdays and ranges", () => {
    expect(runsOn(offer("a", { onlyOn: "Saturdays" }), "2027-01-02")).toBe(true);
    expect(runsOn(offer("a", { onlyOn: "Saturdays" }), "2027-01-03")).toBe(false);
    expect(runsOn(offer("a", { onlyOn: "Wednesdays" }), "2026-12-30")).toBe(true);
    const range = offer("a", { title: "10% off (*from Monday to Saturday)" });
    expect(["2026-12-27", "2026-12-28", "2027-01-02"].map((d) => runsOn(range, d))).toEqual([false, true, true]);
    const wraps = offer("a", { title: "Friday - Sunday: 10% off" });
    expect(["2026-12-27", "2026-12-28", "2027-01-01"].map((d) => runsOn(wraps, d))).toEqual([true, false, true]);
  });
  it("finds the last usable day", () => {
    expect(lastDay(offer("a", { validTill: "2027-03-31", onlyOn: "Saturdays" }))).toBe("2027-03-27");
    expect(lastDay(offer("a", { validTill: "2027-03-31" }))).toBe("2027-03-31");
    expect(lastDay(offer("a"))).toBeUndefined();
  });
});

describe("alertsFor", () => {
  const cities = [{ city: "hyderabad", places: [place("k1", "KFC", "Kondapur"), place("k2", "KFC", "Madhapur"), place("ob", "Olive Bistro")] }];
  const offers = [
    offer("kfc", { validTill: "2026-12-31" }),
    offer("olive", { merchant: "Olive Bistro", atVenue: true, cities: ["hyderabad"], payments: ["RBL Bank"], title: "15% off" }),
    offer("starbucks", { merchant: "Starbucks" }),
  ];
  it("shows visits in the next two weeks with the offers that work that day", () => {
    const list = {
      k1: entry({ date: "2027-01-02" }), k2: entry({ date: "2026-12-30", time: "20:00" }), ob: entry({ date: "2027-01-20" }),
      gone: entry({ date: "2026-12-26" }), been: entry({ status: "been", date: "2026-12-28" }), google: entry({ name: "Shack", city: undefined, date: "2026-12-29" }),
    };
    const { visits } = alertsFor(list, cities, offers, [], TODAY);
    expect(visits.map((v) => [v.id, v.offers.length, v.missed.length])).toEqual([["google", 0, 0], ["k2", 1, 0], ["k1", 0, 1]]);
    expect(whyNot(visits[2].missed[0], "2027-01-02", (d) => d)).toBe("ends 2026-12-31, before you go");
  });
  it("lists each offer once, with the places it's for", () => {
    const r = alertsFor({ k1: entry(), k2: entry(), ob: entry() }, cities, offers, [], TODAY);
    expect(r.placesWithOffers).toBe(3);
    expect(r.running.map((x) => [x.offer.id, x.places.length, x.fresh])).toEqual([["kfc", 2, false], ["olive", 1, false]]);
  });
  it("only counts offers they can pay for", () =>
    expect(alertsFor({ k1: entry(), ob: entry() }, cities, offers, ["RBL Bank"], TODAY).running.map((x) => x.offer.id)).toEqual(["olive"]));
  it("puts offers they haven't seen first", () =>
    expect(alertsFor({ k1: entry(), ob: entry() }, cities, offers, [], TODAY, ["kfc"]).running.map((x) => [x.offer.id, x.fresh]))
      .toEqual([["olive", true], ["kfc", false]]));
});

describe("calendar events", () => {
  it("turns Indian times into UTC, across midnight and the new year", () => {
    expect(span({ day: "2027-01-02", time: "20:00" })).toEqual(["20270102T143000Z", "20270102T163000Z"]);
    expect(span({ day: "2027-01-01", time: "02:00" })).toEqual(["20261231T203000Z", "20261231T223000Z"]);
    expect(span({ day: "2026-12-31" })).toEqual(["20261231", "20270101"]);
  });
  it("writes a file other calendars can read", () => {
    const e = visitEvent("ob", entry({ name: "Olive", date: "2027-01-02", time: "20:00", note: "Lake view; ask\nfor table 4, " + "é".repeat(80) }), place("ob", "Olive, Bistro"), [offer("a")]);
    const ics = toIcs([e]);
    expect(ics).toContain("SUMMARY:Eat at Olive\\, Bistro\r\n");
    expect(ics).toContain("DTSTART:20270102T143000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT120M");
    expect(ics.replace(/\r\n /g, "")).toContain("Lake view\\; ask\\nfor table 4\\, ");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
  });
  it("fills in Google Calendar", () => {
    const q = new URL(googleLink(visitEvent("ob", entry({ date: "2027-01-02", note: "A & B" }), place("ob", "Olive Bistro", "Jubilee Hills")))).searchParams;
    expect(Object.fromEntries(q)).toMatchObject({ action: "TEMPLATE", text: "Eat at Olive Bistro", dates: "20270102/20270103", location: "Olive Bistro, Jubilee Hills" });
    expect(q.get("details")).toContain("A & B");
  });
  it("makes no reminder for an offer with no end", () => {
    expect(endingEvent(offer("a"))).toBeUndefined();
    expect(endingEvent(offer("a", { validTill: "2026-12-31" }))?.day).toBe("2026-12-31");
  });
  it("tells branches apart", () =>
    expect(placeNames([place("1", "KFC", "A"), place("2", "KFC", "B"), place("3", "Olive", "C"), place("4", "X")])).toBe("KFC (A), KFC (B), Olive and 1 more"));
  it("keeps a visit's time", () => {
    expect(showWhen(entry({ date: "2027-01-02", time: "20:00" }))).toMatch(/^Sat, 2 Jan,? 2027 at 8:00 pm$/i);
    expect(cleanList({ a: { date: "2027-01-02", time: "20:00" }, b: { date: "2027-01-02", time: "25:00" } }, NOW)).toMatchObject({ a: { time: "20:00" }, b: { time: undefined } });
  });
});

describe("the calendar to subscribe to", () => {
  afterEach(() => vi.unstubAllEnvs());
  const food = [
    offer("a", { validTill: "2026-12-31" }), offer("b", { validTill: "2026-12-31", merchant: "Subway" }),
    offer("c", { validTill: "2027-01-05", payments: ["HSBC"] }), offer("d", { validTill: "2026-12-20" }), offer("e"),
    offer("f", { validTill: "2026-12-31", category: "Travel" }), offer("g", { validTill: "2027-01-06", cities: ["bengaluru"] }),
    offer("h", { validTill: "2027-01-07", title: "Apply for an Axis credit card and get ₹200" }),
  ];
  it("has one event a day, for their cards and city", () => {
    expect(endingEvents(food, ["Axis Bank"], "hyderabad", TODAY).map((e) => [e.day, e.title])).toEqual([["2026-12-31", "Last day: KFC, Subway"]]);
    expect(endingEvents(food, [], "bengaluru", TODAY).map((e) => e.day)).toEqual(["2026-12-31", "2027-01-05", "2027-01-06"]);
  });
  it("answers with a calendar, understanding the link the site makes", async () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    const { web, google } = feedLinks("mapily.test", ["Axis Bank", "Axis Bank RuPay credit card"], "hyderabad");
    expect(new URL(google).searchParams.get("cid")).toBe(web.replace("https", "webcal"));
    const res = await calendarResponse(web);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(await res.text()).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
  });
});
