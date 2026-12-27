import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { Offer } from "../src/lib/offers";
import { appOffers, bestOf, cleanOuting, isSure, mergeOutings, newOuting, orNames, pack, present, put, setDetails, unpack, whoPays, type Outing, type Person } from "../src/lib/outing";

const offer = (id: string, more: Partial<Offer> = {}): Offer => ({
  id, sourceId: "t", sourceName: "T", url: "https://bank.test", title: "10% off", merchant: "EazyDiner", payments: ["Axis Bank"],
  category: "Food & dining", discount: { percent: 10 }, fetchedAt: "2026-12-27T10:00:00Z", ...more,
});
const person = (id: string, cards: string[], at = 1): Person => ({ id, name: id, cards, at });
const asha = person("Asha", ["Axis Bank"]);
const ravi = person("Ravi", ["RBL Bank"]);
const meera = person("Meera", []);
const outing = (more: Partial<Outing> = {}): Outing => ({ id: "o1", at: 1, people: [asha], places: [], ...more });
const DAY = "2026-12-28"; // A Monday.

describe("whoPays", () => {
  const offers = [
    offer("axis"), offer("rbl", { payments: ["RBL Bank"], discount: { percent: 10, cap: 500, min: 3500 } }),
    offer("flat", { payments: [], discount: { flat: 100 } }), offer("sat", { onlyOn: "Saturdays", discount: { flat: 900 } }),
    offer("over", { validTill: "2026-12-27", discount: { flat: 900 } }), offer("hsbc", { payments: ["HSBC"], discount: { flat: 900 } }),
  ];
  it("finds who can pay, biggest saving first, leaving out what doesn't work that day", () =>
    expect(whoPays(offers, [asha, ravi, meera], 6000, DAY).map((r) => [r.offer.id, r.saving?.amount, orNames(r.payers)]))
      .toEqual([["axis", 600, "Asha"], ["rbl", 500, "Ravi"], ["flat", 100, "Asha, Ravi or Meera"]]));
  it("says when the bill is too small", () =>
    expect(whoPays(offers, [ravi], 3000, DAY).find((r) => r.offer.id === "rbl")?.saving).toEqual({ amount: 0, short: 500 }));
  it("never counts an offer to ask about, or an 'up to', as sure", () => {
    const [ask, upTo] = [offer("ask", { checkFirst: "Call first" }), offer("up", { discount: { cap: 150, min: 600 } })];
    expect([ask, upTo].map((o) => isSure(whoPays([o], [asha], 6000, DAY)[0]))).toEqual([false, false]);
  });
  it("prefers a stated limit when savings are equal, but not over a bigger one", () => {
    const rows = whoPays([offer("open"), offer("capped", { discount: { percent: 10, cap: 500 } })], [asha], 4000, DAY).map((row) => ({ row }));
    expect(bestOf(rows)?.row.offer.id).toBe("capped");
    expect(bestOf([...rows, { row: whoPays([offer("big", { discount: { percent: 15 } })], [asha], 4000, DAY)[0] }])?.row.offer.id).toBe("big");
    expect(bestOf([])).toBeUndefined();
  });
  it("respects the exact card", () =>
    expect(whoPays([offer("amex", { payWith: "Axis Bank American Express credit card" })], [person("A", ["Axis Bank", "Axis Bank Visa credit card"])], 1000, DAY)).toEqual([]));
  it("leaves out delivery apps", () =>
    expect(appOffers([offer("a"), offer("b", { merchant: "Swiggy" }), offer("c", { merchant: "District", category: "Entertainment" })]).map((o) => o.id)).toEqual(["a"]));
});

describe("merging copies", () => {
  it("keeps people added separately, whichever way round", () => {
    const base = outing();
    const a = { ...base, people: put(base.people, { id: "Ravi", name: "Ravi", cards: ["RBL Bank"] }) };
    const b = { ...base, people: put(base.people, { id: "Meera", name: "Meera", cards: [] }) };
    for (const m of [mergeOutings(a, b), mergeOutings(b, a)]) expect(m.people.map((p) => p.name).sort()).toEqual(["Asha", "Meera", "Ravi"]);
  });
  it("lets the latest change win, and doesn't bring back someone removed", () => {
    const removed = { ...outing(), people: put([asha], { id: "Asha", name: "Asha", cards: [], gone: true }) };
    expect(present(mergeOutings(outing(), removed).people)).toEqual([]);
    expect(present(mergeOutings(removed, outing()).people)).toEqual([]);
    const later = setDetails(outing({ bill: 1000 }), { bill: 4000 });
    expect(mergeOutings(outing({ bill: 1000 }), later).bill).toBe(4000);
    expect(mergeOutings(later, outing({ bill: 1000 })).bill).toBe(4000);
  });
  it("still takes a change made after a friend whose clock runs ahead", () => {
    const ahead = Date.now() + 9e6;
    expect(put([person("A", [], ahead)], { id: "A", name: "B", cards: [] })[0]).toMatchObject({ name: "B", at: ahead + 1 });
  });
});

describe("links", () => {
  const full = outing({ name: "Friday 🍛", day: "2027-01-01", bill: 4000, places: [{ id: "p1", name: "Olive Bistro", city: "hyderabad", at: 5 }] });
  it("brings back what was sent, in characters safe for a link", async () => {
    const packed = await pack(full);
    expect(packed).toMatch(/^[\w-]+$/);
    expect(await unpack(packed)).toEqual(full);
  });
  it("stays short enough to send for a big group", async () => {
    const places = Array.from({ length: 10 }, (_, i) => ({ id: crypto.randomUUID(), name: `Restaurant ${i}`, city: "hyderabad", lat: 17.4, lng: 78.4, at: Date.now() }));
    const people = Array.from({ length: 8 }, (_, i) => ({ ...person(`Friend ${i}`, ["Axis Bank", "Axis Bank Visa credit card"]), at: Date.now() }));
    expect((await pack(outing({ places, people }))).length).toBeLessThan(1500);
  });
  it("turns away broken links and ones that unpack into something huge", async () => {
    const packed = await pack(full);
    const huge = deflateRawSync(Buffer.from(JSON.stringify({ id: "x", name: "a".repeat(5e6) }))).toString("base64url");
    for (const bad of ["", "abc", "%%%", packed.slice(0, -12), huge]) expect(await unpack(bad)).toBeUndefined();
  });
  it("drops anything unexpected", () => {
    expect(cleanOuting(null)).toBeUndefined();
    expect(cleanOuting({ name: "no id" })).toBeUndefined();
    const o = cleanOuting({
      id: "x", bill: -5, day: "soon", at: 9e15, people: [{ id: "a", name: "A", cards: ["Axis Bank", "<b>", 5, "Axis Bankrobber"] }, { id: "b" }, "x"],
      places: [{ id: "p", name: "P", city: "goa", url: "javascript:alert(1)", lat: 500 }],
    }, 1000)!;
    expect(o).toMatchObject({ at: 1000, bill: undefined, day: undefined });
    expect(o.people).toEqual([{ id: "a", at: 0, name: "A", cards: ["Axis Bank"] }]);
    expect(o.places[0]).toMatchObject({ city: undefined, url: undefined, lat: undefined });
  });
  it("makes different ids", () => expect(newOuting().id).not.toBe(newOuting().id));
});
