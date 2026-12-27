import { describe, expect, it } from "vitest";
import { placesWithDineIn } from "../src/lib/dine-in";
import { rankFor, type Offer } from "../src/lib/offers";
import type { Place } from "../src/lib/places";

const place = (id: string, name: string): Place => ({
  id, name, category: "Restaurants", kind: "restaurant", lat: 17.4, lng: 78.4, confidence: 0.9,
});
const at = (merchant: string) => ({ merchant, atVenue: true }) as Offer;
const ids = (offer: Offer, ...places: Place[]) => [...placesWithDineIn([offer], places).keys()];

describe("placesWithDineIn", () => {
  it.each([
    ["The Fisherman's Wharf", "Fishermans Wharf, Hyderabad"],
    ["Olive Bistro", "Olive Bistro & Bar"],
    ["Café Toscano", "Toscano"],
    ["Yauatcha", "Yauatcha Bengaluru"],
  ])("knows %s is %s", (bank, map) => expect(ids(at(bank), place("a", map))).toEqual(["a"]));

  it("does not confuse different restaurants", () => {
    expect(ids(at("Olive Bistro"), place("a", "Olive Garden"), place("b", "Olive"))).toEqual([]);
    expect(ids(at("Infinity"), place("a", "RMZ Infinity BLR"))).toEqual([]);
    expect(ids(at("The Bar"), place("a", "The Kitchen"))).toEqual([]);
  });
  it("matches none when several branches share the name", () =>
    expect(ids(at("Hard Rock Café"), place("a", "Hard Rock Cafe"), place("b", "Hard Rock Cafe"))).toEqual([]));
  it("ignores offers that aren't for one restaurant", () => expect(ids({ merchant: "KFC" } as Offer, place("a", "KFC"))).toEqual([]));
});

it("works out no saving for an offer the bank wants you to ask about first", () => {
  const offer = { merchant: "Olive Bistro", discount: { percent: 15 } } as Offer;
  expect(rankFor(1000, [offer])[0].saving?.amount).toBe(150);
  expect(rankFor(1000, [{ ...offer, checkFirst: "Call first" }])[0].saving).toBeUndefined();
});
