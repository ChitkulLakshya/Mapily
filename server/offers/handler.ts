import { readFile } from "node:fs/promises";
import path from "node:path";
import type { OffersResponse } from "../../shared/offer.js";
import { collectOffers } from "./collect.js";
import { SOURCES } from "./sources/index.js";

export const SNAPSHOT = path.join(process.cwd(), "public", "data", "offers.json");

async function loadSaved(): Promise<OffersResponse | undefined> {
  try {
    return JSON.parse(await readFile(SNAPSHOT, "utf8"));
  } catch {
    return undefined;
  }
}

/** Fresh for 30 minutes, then served stale for up to a day while a new copy is read. */
export async function offersResponse(): Promise<Response> {
  const body = await collectOffers(SOURCES, await loadSaved());
  const anyLive = body.sources.some((s) => s.state === "live");
  return Response.json(body, {
    headers: {
      "cache-control": "public, max-age=60",
      "vercel-cdn-cache-control": anyLive
        ? "max-age=1800, stale-while-revalidate=86400"
        : "max-age=60, stale-while-revalidate=600",
    },
  });
}
