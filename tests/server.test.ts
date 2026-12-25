import { afterEach, describe, expect, it, vi } from "vitest";
import { collectOffers } from "../server/offers/collect";
import { readPage, robotsAllow } from "../server/offers/http";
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

describe("collectOffers when a bank misbehaves", () => {
  const saved = () => collectOffers([source(async () => [{ title: "10% off on Zomato, valid till 31 Dec 2026" }])], undefined, now);

  it("keeps the other banks' offers when one is too slow", async () => {
    const slow: Source = { ...source(() => new Promise(() => {})), id: "slow" };
    const quick = source(async () => [{ title: "10% off on Swiggy" }]);
    const r = await collectOffers([slow, quick], undefined, now, 30);
    expect(r.sources.map((s) => s.state)).toEqual(["down", "live"]);
  });
  it("uses the saved copy when a page lists only expired offers", async () => {
    const r = await collectOffers([source(async () => [{ title: "20% off on Swiggy, valid till 1 Dec 2026" }])], await saved(), now);
    expect(r.sources[0]).toMatchObject({ state: "saved", count: 1 });
  });
});

describe("readPage", () => {
  const site = (pages: Record<string, () => Response>) =>
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (pages[url] ?? (() => new Response("", { status: 404 })))()));
  const to = (location: string) => () => new Response(null, { status: 302, headers: { location } });
  afterEach(() => vi.unstubAllGlobals());

  it("follows an allowed redirect", async () => {
    site({ "https://a.test/offers": to("/new"), "https://a.test/new": () => new Response("hello") });
    expect(await readPage("https://a.test/offers")).toBe("hello");
  });
  it("never requests a page the redirect target's robots.txt forbids", async () => {
    site({ "https://b.test/offers": to("https://c.test/private"), "https://c.test/robots.txt": () => new Response("User-agent: *\nDisallow: /private") });
    await expect(readPage("https://b.test/offers")).rejects.toThrow("robots.txt");
    expect(vi.mocked(fetch).mock.calls.map(([u]) => u)).not.toContain("https://c.test/private");
  });
  describe("when robots.txt is slow", () => {
    /** A fetch that only ends when it is cancelled. Returns the signal each request was given. */
    const hang = () => {
      const signals: AbortSignal[] = [];
      vi.stubGlobal("fetch", vi.fn((_: string, init: RequestInit) => new Promise((_, reject) => {
        signals.push(init.signal!);
        init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
      })));
      return signals;
    };

    it("cancels the request at the source's deadline, and asks afresh next time", async () => {
      const signals = hang();
      const slow = source(async (signal) => [{ title: await readPage("https://e.test/x", signal) }]);
      expect((await collectOffers([slow], undefined, now, 30)).sources[0].state).toBe("down");
      expect(signals.map((s) => s.aborted)).toEqual([true]);
      site({ "https://e.test/x": () => new Response("ok") });
      expect(await readPage("https://e.test/x")).toBe("ok");
    });
    it("keeps it going while another reader still waits for it", async () => {
      const signals = hang();
      const [first, second] = [new AbortController(), new AbortController()];
      const reads = [first, second].map((c) => readPage("https://f.test/x", c.signal).catch(() => "stopped"));
      first.abort();
      expect(await reads[0]).toBe("stopped");
      expect(signals.map((s) => s.aborted)).toEqual([false]);
      second.abort();
      expect(await reads[1]).toBe("stopped");
      expect(signals.map((s) => s.aborted)).toEqual([true]);
    });
  });
  it("reads robots.txt again after an hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    site({ "https://d.test/x": () => new Response("ok") });
    await readPage("https://d.test/x");
    vi.setSystemTime(Date.now() + 61 * 60_000);
    site({ "https://d.test/robots.txt": () => new Response("User-agent: *\nDisallow: /") });
    await expect(readPage("https://d.test/x")).rejects.toThrow("robots.txt");
    vi.useRealTimers();
  });
});
