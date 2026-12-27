import { readFile } from "node:fs/promises";
import path from "node:path";
import type { OffersResponse } from "../../shared/offer.js";
import { collectOffers } from "./collect.js";
import { SOURCES } from "./sources/index.js";

export const SNAPSHOT = path.join(process.cwd(), "public", "data", "offers.json");

export async function loadSaved(): Promise<OffersResponse | undefined> {
  try {
    return JSON.parse(await readFile(SNAPSHOT, "utf8"));
  } catch {
    return undefined;
  }
}

/** Seconds an answer stays fresh. When a source failed, it is tried again sooner. */
const FRESH = { all: 1800, some: 300, none: 60 };

/** Once no longer fresh, an answer is still served while a new copy is read. */
export async function offersResponse(): Promise<Response> {
  const body = await collectOffers(SOURCES, await loadSaved());
  const live = body.sources.filter((s) => s.state === "live").length;
  const fresh = live === body.sources.length ? FRESH.all : live ? FRESH.some : FRESH.none;
  return Response.json(body, {
    headers: {
      "cache-control": "public, max-age=60",
      "vercel-cdn-cache-control": `max-age=${fresh}, stale-while-revalidate=${live ? 86400 : 600}`,
    },
  });
}
