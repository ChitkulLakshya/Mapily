import { isCurrent, type Offer, type OffersResponse, type SourceStatus } from "../../shared/offer.js";
import { toOffer, type Source } from "./source.js";

/** Leaves room to answer before the function's own 30-second limit. */
const SOURCE_DEADLINE_MS = 20_000;

/** Read one source, giving up at the deadline even if the reader ignores the signal. */
async function readInTime(source: Source, ms: number) {
  const signal = AbortSignal.timeout(ms);
  const late = new Promise<never>((_, reject) =>
    signal.addEventListener("abort", () => reject(new Error(`took over ${ms / 1000} seconds`)), { once: true }),
  );
  return Promise.race([source.read(signal), late]);
}

/**
 * Read every source at once. A source that fails, or suddenly reads as empty, falls
 * back to what was last saved for it and is marked "saved" so the page can say so.
 */
export async function collectOffers(
  sources: Source[],
  saved?: OffersResponse,
  now = new Date(),
  deadlineMs = SOURCE_DEADLINE_MS,
): Promise<OffersResponse> {
  const fetchedAt = now.toISOString();
  const today = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

  const read = await Promise.all(
    sources.map(async (source): Promise<{ offers: Offer[]; status: SourceStatus }> => {
      const base = { id: source.id, name: source.name, url: source.url };
      const keep = (list: Offer[]) => [...new Map(list.filter((o) => isCurrent(o, today)).map((o) => [o.id, o])).values()];
      try {
        const all = (await readInTime(source, deadlineMs)).map((raw) => toOffer(source, raw, fetchedAt)).filter((o) => o !== undefined);
        const offers = keep(all);
        if (!offers.length) throw new Error("no current offers found on the page");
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
