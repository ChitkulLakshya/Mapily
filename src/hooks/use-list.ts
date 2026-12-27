import { toast } from "sonner";
import { useStored } from "@/hooks/use-stored";
import { newEntry, type Entry, type List } from "@/lib/list";
import type { Place } from "@/lib/places";

/** Places saved before the list existed were kept as place id → city. */
function savedBefore(): List {
  try {
    const old: Record<string, string> = JSON.parse(localStorage.getItem("mapily.places") ?? "{}");
    const now = new Date().toISOString();
    return Object.fromEntries(Object.entries(old).map(([id, city]) => [id, { name: "", city, status: "want", added: now, updated: now }]));
  } catch {
    return {};
  }
}
const START = savedBefore();

export function useList() {
  const [list, setList] = useStored<List>("mapily.list", START);
  const remove = (id: string) => {
    const gone = list[id];
    setList((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== id)));
    toast(`Removed ${gone.name || "a place"} from your list`, {
      action: { label: "Undo", onClick: () => setList((now) => ({ ...now, [id]: gone })) },
    });
  };
  const toggle = (place: Place, city: string) =>
    list[place.id] ? remove(place.id) : setList((now) => ({ ...now, [place.id]: newEntry(place, city) }));
  const edit = (id: string, change: Partial<Entry>) =>
    setList((now) => (now[id] ? { ...now, [id]: { ...now[id], ...change, updated: new Date().toISOString() } } : now));
  return { list, setList, toggle, remove, edit };
}
