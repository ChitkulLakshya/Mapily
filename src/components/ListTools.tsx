import { useState } from "react";
import { useList } from "@/hooks/use-list";
import { backupOf, mergeLists, type List } from "@/lib/list";
import { CITIES, loadPlaces } from "@/lib/places";
import { todayInIndia } from "@/lib/offers";

interface Preview {
  onMap: List;
  elsewhere: List;
  backup: List;
}

const link = "min-h-10 font-semibold underline underline-offset-4";
const count = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "place" : "places"}`;

/** Bring places in from Google Maps or a saved copy, and take a copy out. */
export const ListTools = () => {
  const { list, setList } = useList();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [keepOthers, setKeepOthers] = useState(true);

  const read = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setPreview(undefined);
    setMessage("");
    try {
      const { matchFound, readExport } = await import("@/lib/import-list");
      const { found, backup } = await readExport(files);
      const cities = found.length
        ? await Promise.all(CITIES.map(async (c) => ({ city: c.id, places: (await loadPlaces(c.id)).places })))
        : [];
      const matched = matchFound(found, cities);
      if (found.length || Object.keys(backup).length) setPreview({ ...matched, backup });
      else setMessage("No saved places in that file. Choose the zip from Google Takeout, or one of the lists inside it.");
    } catch (err) {
      console.warn(err);
      setMessage("That file couldn't be read. If it's a zip, unzip it and choose the files in its “Saved” folder.");
    } finally {
      setBusy(false);
    }
  };

  const sizes = preview && {
    onMap: Object.keys(preview.onMap).length,
    elsewhere: Object.keys(preview.elsewhere).length,
    backup: Object.keys(preview.backup).length,
  };
  const chosen = preview && { ...preview.backup, ...preview.onMap, ...(keepOthers && preview.elsewhere) };
  const fresh = chosen ? Object.keys(chosen).filter((id) => !list[id]).length : 0;
  const add = () => {
    setList((now) => mergeLists(now, chosen!));
    setPreview(undefined);
    setMessage(fresh ? `Added ${count(fresh)} to your list.` : "Your list already had all of these.");
  };

  const download = () => {
    const href = URL.createObjectURL(new Blob([backupOf(list)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href, download: `mapily-list-${todayInIndia()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  };

  return (
    <section className="mt-12 rounded-xl border bg-card p-5" aria-labelledby="bring-in">
      <h2 id="bring-in" className="text-2xl font-bold">
        Bring in your Google Maps places
      </h2>
      <ol className="mt-3 list-decimal space-y-1 pl-5">
        <li>
          Open{" "}
          <a className="font-semibold underline underline-offset-4" href="https://takeout.google.com/" target="_blank" rel="noopener noreferrer">
            Google Takeout
          </a>{" "}
          and press “Deselect all”.
        </li>
        <li>Tick “Saved” and “Maps (your places)”, then create the export.</li>
        <li>Google emails you a zip file. Download it and choose it here.</li>
      </ol>
      <p className="mt-3 text-muted-foreground">The file is read on this device and isn't uploaded.</p>
      <label className="mt-4 grid w-fit max-w-full gap-1 font-medium">
        Your export, or a copy of your Mapily list
        <input
          type="file"
          multiple
          accept=".zip,.csv,.json"
          disabled={busy}
          onChange={(e) => {
            read([...(e.target.files ?? [])]);
            e.target.value = ""; // So the same file can be chosen again.
          }}
          className="max-w-full text-base font-normal file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-primary file:px-4 file:font-semibold file:text-primary-foreground"
        />
      </label>
      <div role="status" className="mt-3 font-medium empty:hidden">
        {busy ? "Reading your file…" : message}
      </div>
      {sizes && (
        <div className="mt-3 border-t pt-4">
          <p className="text-lg font-bold">Found {count(sizes.onMap + sizes.elsewhere + sizes.backup)}</p>
          <ul className="mt-1 list-disc pl-5">
            {sizes.backup > 0 && <li>{count(sizes.backup)} from your copy</li>}
            {sizes.onMap > 0 && <li>{sizes.onMap === 1 ? "1 is" : `${sizes.onMap} are`} on our map</li>}
            {sizes.elsewhere > 0 && (
              <li>{sizes.elsewhere === 1 ? "1 isn't" : `${sizes.elsewhere} aren't`} on our map, or could be one of several branches</li>
            )}
          </ul>
          {sizes.elsewhere > 0 && (
            <label className="mt-2 flex min-h-10 w-fit cursor-pointer items-center gap-2">
              <input type="checkbox" checked={keepOthers} onChange={(e) => setKeepOthers(e.target.checked)} className="h-5 w-5 accent-[hsl(var(--primary))]" />
              Add those too, with their Google Maps link
            </label>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <button type="button" onClick={add} className="min-h-11 rounded-lg bg-primary px-5 font-semibold text-primary-foreground">
              {fresh ? `Add ${count(fresh)}` : "Nothing new to add"}
            </button>
            <button type="button" className={link} onClick={() => setPreview(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {Object.keys(list).length > 0 && (
        <p className="mt-5 border-t pt-4">
          Your list stays in this browser. Clearing its data deletes the list, so keep a copy.{" "}
          <button type="button" className={link} onClick={download}>
            Download a copy
          </button>
        </p>
      )}
    </section>
  );
};
