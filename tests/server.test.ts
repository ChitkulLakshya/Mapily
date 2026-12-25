import { describe, expect, it, vi } from "vitest";
import { collectOffers } from "../server/offers/collect";
import { robotsAllow } from "../server/offers/http";
import { toOffer, type Source } from "../server/offers/source";

const source = (read: Source["read"]): Source => ({ id: "test", name: "Test Bank", url: "https://bank.test/offers", read });
const now = new Date("2026-12-25T06:00:00Z");

describe("robotsAllow", () => {
  const txt = "User-agent: *\nDisallow: /private\nAllow: /private/offers\nDisallow: /*.pdf$\n\nUser-agent: OtherBot\nDisallow: /";
  it.each([
    ["/offers", true],
    ["/private/x", false],
    ["/private/offers/1", true],
    ["/a/b.pdf", false],
    ["/a/b.pdf?x=1", true],
  ])("%s", (path, want) => expect(robotsAllow(txt, path)).toBe(want));
  it("follows a group written for us", () =>
    expect(robotsAllow("User-agent: *\nAllow: /\n\nUser-agent: OffersReader\nDisallow: /", "/")).toBe(false));
});

describe("toOffer", () => {
  it("fills cap and minimum from the small print", () => {
    const o = toOffer(source(async () => []), {
      title: "15% off on Swiggy",
      detail: "Maximum discount Rs. 100. Minimum order Rs. 500. Use code ICICI15. Valid till 31 Dec 2026",
      payments: ["ICICI Bank"],
    }, now.toISOString());
    expect(o).toMatchObject({
      merchant: "Swiggy", code: "ICICI15", validTill: "2026-12-31",
      discount: { percent: 15, cap: 100, min: 500 },
    });
  });
  it("drops offers with no known merchant", () =>
    expect(toOffer(source(async () => []), { title: "10% off flights" }, now.toISOString())).toBeUndefined());
});

describe("collectOffers", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const good = source(async () => [
    { title: "10% off on Zomato, valid till 31 Dec 2026" },
    { title: "20% off on Swiggy, valid till 1 Dec 2026" },
  ]);

  it("drops expired offers", async () => {
    const r = await collectOffers([good], undefined, now);
    expect(r.offers.map((o) => o.merchant)).toEqual(["Zomato"]);
    expect(r.sources[0]).toMatchObject({ state: "live", count: 1 });
  });

  it("falls back to the saved copy, keeping its original time", async () => {
    const saved = await collectOffers([good], undefined, new Date("2026-12-20T00:00:00Z"));
    const broken = source(async () => { throw new Error("answered 403"); });
    const r = await collectOffers([broken], saved, now);
    expect(r.sources[0]).toMatchObject({ state: "saved", count: 1, checkedAt: "2026-12-20T00:00:00.000Z" });
  });

  it("reports a source as down when there is nothing saved", async () => {
    const r = await collectOffers([source(async () => [])], undefined, now);
    expect(r.sources[0]).toMatchObject({ state: "down", count: 0 });
  });
});
