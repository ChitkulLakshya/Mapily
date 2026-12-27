import { coreName } from "./dine-in";
import { cleanList, NOTE_LIMIT, type Entry, type List, type Status } from "./list";
import { CITIES, distanceKm, type Place } from "./places";
import { readZip } from "./zip";

/** A place as a Google export gives it. */
export interface Found {
  name: string;
  status: Status;
  url?: string;
  note?: string;
  lat?: number;
  lng?: number;
}

const BIGGEST = 20e6;
const MAPS_LINK = /^https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]+\/(?:maps|\?cid|\?q)|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps)/i;

/** Rows of a CSV file, with quoted commas, quotes and line breaks. */
export function parseCsv(csv: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const s = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') cell += s[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows[rows.length - 1].push(cell);
      cell = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** The point in a Google Maps link, when it has one. */
export function pointIn(url: string): { lat: number; lng: number } | undefined {
  const m = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? url.match(/[@/=](-?\d{1,2}\.\d+),\+?(-?\d{1,3}\.\d+)/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : undefined;
}

/** One saved list, such as "Want to go.csv". Lists can hold web pages too, which aren't places. */
export function readListCsv(csv: string, fileName: string): Found[] {
  const rows = parseCsv(csv);
  // A list's description can come before its headings.
  const top = rows.findIndex((r) => ["title", "url"].every((h) => r.some((c) => c.trim().toLowerCase() === h)));
  if (top < 0) return [];
  const column = (name: string) => rows[top].findIndex((c) => c.trim().toLowerCase() === name);
  const [title, url, note, comment] = ["title", "url", "note", "comment"].map(column);
  const status = /\b(travell?ed|visited|been)\b/i.test(fileName) ? "been" : "want";
  return rows
    .slice(top + 1)
    .map((r) => ({
      name: (r[title] ?? "").trim(),
      url: (r[url] ?? "").trim(),
      note: [r[note], r[comment]].map((x) => x?.trim()).filter(Boolean).join(" ") || undefined,
    }))
    .filter((r) => r.name && MAPS_LINK.test(r.url))
    .map((r) => ({ ...r, status, ...pointIn(r.url) }));
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const str = (...vs: unknown[]) => vs.find((v): v is string => typeof v === "string" && !!v.trim())?.trim();

/** Starred places and reviews. Google has used two spellings for these fields. */
export function readGeoJson(json: unknown): Found[] {
  const { features } = obj(json);
  if (!Array.isArray(features)) return [];
  return features.flatMap((f): Found[] => {
    const p = obj(obj(f).properties);
    const where = obj(p.location ?? p.Location);
    const name = str(where.name, where["Business Name"], p.Title, p.name);
    if (!name) return [];
    const [lng, lat] = (obj(obj(f).geometry).coordinates as unknown[] | undefined) ?? [];
    const known = typeof lat === "number" && typeof lng === "number" && (lat !== 0 || lng !== 0);
    const reviewed = Object.keys(p).some((k) => /^(five_star_rating|review_text)/.test(k));
    return [{
      name,
      status: reviewed ? "been" : "want",
      url: str(p.google_maps_url, p["Google Maps URL"]),
      note: str(p.Comment, p.comment),
      ...(known && { lat, lng }),
    }];
  });
}

/** What's in the files someone picked: a Google export, zipped or not, or a copy of a Mapily list. */
export async function readExport(files: File[]): Promise<{ found: Found[]; backup: List }> {
  const found: Found[] = [];
  let backup: List = {};
  const take = async (name: string, read: () => Promise<string>) => {
    const short = name.split("/").pop()!;
    if (/\.csv$/i.test(short)) found.push(...readListCsv(await read(), short));
    else if (/\.json$/i.test(short)) {
      let json: unknown;
      try {
        json = JSON.parse(await read());
      } catch {
        return; // Not JSON after all, so there's nothing in it for us.
      }
      if (obj(json).app === "mapily") backup = { ...backup, ...cleanList(obj(json).list) };
      else found.push(...readGeoJson(json));
    }
  };
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      for (const e of await readZip(file)) if (e.size < BIGGEST) await take(e.name, () => e.text());
    } else if (file.size < BIGGEST) await take(file.name, () => file.text());
  }
  return { found, backup };
}

/** Same name within this distance is the same place. */
const NEAR_KM = 0.3;

/** Tie what Google calls a place to ours. A name with several branches is only tied when the export says where it is. */
export function matchFound(found: Found[], cities: { city: string; places: Place[] }[], now = new Date().toISOString()) {
  const byName = new Map<string, { city: string; place: Place }[]>();
  for (const { city, places } of cities)
    for (const place of places) {
      const key = coreName(place.name);
      const same = byName.get(key);
      if (same) same.push({ city, place });
      else byName.set(key, [{ city, place }]);
    }
  const onMap: List = {};
  const elsewhere: List = {};
  for (const f of found) {
    const named = byName.get(coreName(f.name)) ?? [];
    const here: [number, number] | undefined = f.lat !== undefined && f.lng !== undefined ? [f.lat, f.lng] : undefined;
    const near = here && named.map((n) => ({ ...n, km: distanceKm(here, [n.place.lat, n.place.lng]) }))
      .filter((n) => n.km <= NEAR_KM).sort((a, b) => a.km - b.km)[0];
    const hit = here ? near : named.length === 1 ? named[0] : undefined;
    const entry: Entry = {
      name: hit?.place.name ?? f.name.slice(0, 200),
      status: f.status,
      city: hit?.city ?? (here && CITIES.find((c) => distanceKm(here, c.centre) < 40)?.id),
      url: hit ? undefined : f.url && /^https?:\/\//i.test(f.url) ? f.url : undefined,
      lat: hit?.place.lat ?? f.lat,
      lng: hit?.place.lng ?? f.lng,
      note: f.note?.slice(0, NOTE_LIMIT),
      added: now,
      updated: now,
    };
    const list = hit ? onMap : elsewhere;
    const id = hit?.place.id ?? `google:${entry.url ?? f.name}`;
    const had = list[id];
    // The same place can be in several lists. Having been there says more than wanting to go.
    list[id] = had ? { ...had, status: had.status === "been" ? "been" : entry.status, note: had.note ?? entry.note } : entry;
  }
  return { onMap, elsewhere };
}
