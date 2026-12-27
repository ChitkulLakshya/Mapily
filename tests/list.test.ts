import { describe, expect, it } from "vitest";
import { matchFound, parseCsv, pointIn, readExport, readGeoJson, readListCsv } from "../src/lib/import-list";
import { backupOf, byPlan, cleanList, mergeLists, type Entry } from "../src/lib/list";
import type { Place } from "../src/lib/places";
import { readZip } from "../src/lib/zip";

const NOW = "2026-12-27T10:00:00.000Z";
const place = (id: string, name: string, lat = 17.4, lng = 78.4): Place => ({
  id, name, lat, lng, category: "Restaurants", kind: "restaurant", confidence: 0.9,
});
const entry = (more: Partial<Entry> = {}): Entry => ({ name: "A", status: "want", added: NOW, updated: NOW, ...more });
/** Made with Python's zipfile: a packed "Takeout/Saved/Travelled.csv" and a stored "Takeout/ré.txt". */
const ZIP = "UEsDBBQAAAAIAAAAIQAXKGwXMwAAADEAAAAbAAAAVGFrZW91dC9TYXZlZC9UcmF2ZWxsZWQuY3N2C8ksyUnV8csvSdUJDfLh8k4sykwq1dHJKCkpKLbS189NLCjWSywo0EvPz9dLz9Gv4AIAUEsDBBQAAAgAAAAAIQCsKpPYAgAAAAIAAAAPAAAAVGFrZW91dC9yw6kudHh0aGlQSwECFAMUAAAACAAAACEAFyhsFzMAAAAxAAAAGwAAAAAAAAAAAAAAgAEAAAAAVGFrZW91dC9TYXZlZC9UcmF2ZWxsZWQuY3N2UEsBAhQDFAAACAAAAAAhAKwqk9gCAAAAAgAAAA8AAAAAAAAAAAAAAIABbAAAAFRha2VvdXQvcsOpLnR4dFBLBQYAAAAAAgACAIYAAACbAAAAAAA=";
const zip = () => new File([Buffer.from(ZIP, "base64")], "takeout.zip");

describe("Google exports", () => {
  it("reads quoted CSV cells", () =>
    expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n\r\ne,f')).toEqual([["a", 'b, "c"\nd'], ["e", "f"]]));
  it("reads a list, skipping its description and anything that isn't a map place", () =>
    expect(readListCsv(`Weekend ideas,,\nTitle,Note,URL,Tags,Comment\nOlive Bistro,Lake view,https://www.google.com/maps/place/Olive+Bistro/data=!4m2,,Book ahead
A recipe,,https://example.com/maps,,\nBad,,javascript:alert(1),,\n,,https://www.google.com/maps/x,,`, "Want to go.csv"))
      .toMatchObject([{ name: "Olive Bistro", note: "Lake view Book ahead", status: "want" }]));
  it("marks places from a list of visited ones as been", () =>
    expect(readListCsv("Title,URL\nA,https://maps.app.goo.gl/x", "Travelled.csv")[0].status).toBe("been"));
  it("ignores other CSV files", () => expect(readListCsv("Date,Steps\n2026-01-01,4000", "Fitness.csv")).toEqual([]));
  it("finds the point in a link", () => {
    expect(pointIn("https://www.google.com/maps/place/X/@17.1,78.2,17z/data=!3d17.41!4d78.45")).toEqual({ lat: 17.41, lng: 78.45 });
    expect(pointIn("https://www.google.com/maps/search/17.41,78.45")).toEqual({ lat: 17.41, lng: 78.45 });
    expect(pointIn("https://www.google.com/maps/place/X/data=!4m2!3m1!1s0x3b:0x1")).toBeUndefined();
  });
  it("reads starred places and reviews in both of Google's spellings", () => {
    const f = (coordinates: number[], properties: object) => ({ type: "Feature", geometry: { coordinates }, properties });
    const found = readGeoJson({ features: [
      f([78.4, 17.4], { google_maps_url: "http://maps.google.com/?cid=1", location: { name: "New" } }),
      f([0, 0], { Title: "Old", "Google Maps URL": "http://maps.google.com/?cid=2", Location: {} }),
      f([78.4, 17.4], { five_star_rating_published: 5, location: { name: "Rated" } }),
      f([78.4, 17.4], {}),
    ] });
    expect(found).toMatchObject([{ name: "New", lat: 17.4, status: "want" }, { name: "Old" }, { name: "Rated", status: "been" }]);
    expect(found[1].lat).toBeUndefined();
    expect(readGeoJson([1, 2])).toEqual([]);
  });
  it("opens a zip", async () => {
    const files = await readZip(zip());
    expect(files.map((f) => f.name)).toEqual(["Takeout/Saved/Travelled.csv", "Takeout/ré.txt"]);
    expect(await files[1].text()).toBe("hi");
    expect((await readExport([zip()])).found).toMatchObject([{ name: "Karibu", status: "been" }]);
    await expect(readZip(new Blob(["not a zip at all, sorry"]))).rejects.toThrow("not a zip");
  });
});

describe("matchFound", () => {
  const cities = [{ city: "hyderabad", places: [place("kfc1", "KFC"), place("kfc2", "KFC", 17.5), place("ob", "Olive Bistro")] }];
  it("ties a name we have once", () =>
    expect(matchFound([{ name: "Olive Bistro & Bar", status: "want", url: "https://maps.google.com/?cid=1" }], cities).onMap)
      .toMatchObject({ ob: { name: "Olive Bistro", city: "hyderabad", url: undefined } }));
  it("needs a location to pick a branch", () => {
    expect(Object.keys(matchFound([{ name: "KFC", status: "want", lat: 17.501, lng: 78.4 }], cities).onMap)).toEqual(["kfc2"]);
    expect(matchFound([{ name: "KFC", status: "want" }], cities).onMap).toEqual({});
  });
  it("doesn't tie the same name in another town", () => {
    const { onMap, elsewhere } = matchFound([{ name: "Olive Bistro", status: "want", url: "https://maps.google.com/?cid=9", lat: 19, lng: 72.8 }], cities);
    expect(onMap).toEqual({});
    expect(elsewhere["google:https://maps.google.com/?cid=9"]).toMatchObject({ name: "Olive Bistro", city: undefined });
  });
  it("joins a place found in two lists", () =>
    expect(matchFound([{ name: "Olive Bistro", status: "want", note: "Lake" }, { name: "Olive Bistro", status: "been" }], cities).onMap.ob)
      .toMatchObject({ status: "been", note: "Lake" }));
});

describe("the list", () => {
  it("never overwrites what someone wrote", () =>
    expect(mergeLists({ a: entry({ note: "Mine", status: "been" }) }, { a: entry({ note: "Theirs", date: "2027-01-02" }), b: entry() }))
      .toMatchObject({ a: { note: "Mine", status: "been", date: "2027-01-02" }, b: { name: "A" } }));
  it("comes back from a copy as it was", async () => {
    const list = { a: entry({ note: "Hi", date: "2027-01-02" }) };
    expect((await readExport([new File([backupOf(list)], "copy.json")])).backup).toEqual(list);
  });
  it("drops anything unsafe or broken in a copy", () => {
    expect(cleanList({ a: { name: 5, url: "javascript:alert(1)", date: "2026-13-45", status: "x", note: "n".repeat(900) }, b: null }, NOW).a)
      .toMatchObject({ name: "", url: undefined, date: undefined, status: "want", note: "n".repeat(500), added: NOW });
    expect(cleanList("nonsense")).toEqual({});
  });
  it("puts planned visits first and latest visits before older ones", () => {
    const list = { old: entry({ status: "been", date: "2026-01-01" }), recent: entry({ status: "been", date: "2026-12-01" }),
      later: entry({ date: "2027-02-01" }), someday: entry(), soon: entry({ date: "2027-01-01" }) };
    expect(Object.entries(list).sort(byPlan).map(([id]) => id)).toEqual(["soon", "later", "someday", "recent", "old"]);
  });
});
