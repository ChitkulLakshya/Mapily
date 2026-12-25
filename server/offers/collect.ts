import { isCurrent, type Offer, type OffersResponse, type SourceStatus } from "../../shared/offer.js";
import { toOffer, type Source } from "./source.js";

/**
 * Read every source at once. A source that fails, or suddenly reads as empty, falls
 * back to what was last saved for it and is marked "saved" so the page can say so.
 */
export async function collectOffers(
  sources: Source[],
  saved?: OffersResponse,
  now = new Date(),
): Promise<OffersResponse> {
  const fetchedAt = now.toISOString();
  const today = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

  const read = await Promise.all(
    sources.map(async (source): Promise<{ offers: Offer[]; status: SourceStatus }> => {
      const base = { id: source.id, name: source.name, url: source.url };
      const keep = (list: Offer[]) => [...new Map(list.filter((o) => isCurrent(o, today)).map((o) => [o.id, o])).values()];
      try {
        const all = (await source.read()).map((raw) => toOffer(source, raw, fetchedAt)).filter((o) => o !== undefined);
        if (!all.length) throw new Error("no offers found on the page");
        const offers = keep(all);
        return { offers, status: { ...base, state: "live", count: offers.length, checkedAt: fetchedAt } };
      } catch (err) {
        console.warn(`[offers] ${source.id}: ${err instanceof Error ? err.message : err}`);
        const offers = keep(saved?.offers.filter((o) => o.sourceId === source.id) ?? []);
        return {
          offers,
          status: { ...base, state: offers.length ? "saved" : "down", count: offers.length, checkedAt: offers[0]?.fetchedAt },
        };
      }
    }),
  );

  return { generatedAt: fetchedAt, offers: read.flatMap((r) => r.offers), sources: read.map((r) => r.status) };
}
