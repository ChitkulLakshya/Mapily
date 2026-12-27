import { useCallback, useState } from "react";
import { useStored } from "@/hooks/use-stored";
import { mergeOutings, newOuting, type Outing } from "@/lib/outing";

const NONE: Record<string, Outing> = {};

/** Outings kept in this browser, and the one being looked at. A new one is kept once something is put in it. */
export function useOutings() {
  const [kept, setKept] = useStored("mapily.outings", NONE);
  const [currentId, setCurrentId] = useStored("mapily.outing", "");
  const [blank, setBlank] = useState(newOuting);
  const outing = kept[currentId] ?? blank;

  const update = (change: (now: Outing) => Outing) => {
    setKept((all) => ({ ...all, [outing.id]: change(all[outing.id] ?? outing) }));
    setCurrentId(outing.id);
  };
  /** Opens one from a link, adding it to what's already here. */
  const open = useCallback(
    (theirs: Outing) => {
      setKept((all) => ({ ...all, [theirs.id]: all[theirs.id] ? mergeOutings(all[theirs.id], theirs) : theirs }));
      setCurrentId(theirs.id);
    },
    [setKept, setCurrentId],
  );
  const start = () => {
    setBlank(newOuting());
    setCurrentId("");
  };
  const remove = () => {
    setKept((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== outing.id)));
    start();
  };
  return { outing, kept, isKept: outing.id in kept, update, open, start, remove, choose: setCurrentId };
}
