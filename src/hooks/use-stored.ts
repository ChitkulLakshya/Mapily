import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** Choices the browser refused to store. They last until the page closes. */
const unsaved = new Map<string, unknown>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, initial: T): T {
  if (unsaved.has(key)) return unsaved.get(key) as T;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage is blocked: use the default.
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value = initial;
  try {
    if (raw !== null) value = JSON.parse(raw);
  } catch {
    // Unreadable value: use the default.
  }
  cache.set(key, { raw, value });
  return value;
}

function subscribe(fn: () => void) {
  // Another tab managed to store a newer choice, so it replaces one this tab couldn't store.
  const onStorage = (e: StorageEvent) => {
    if (e.key) unsaved.delete(e.key);
    else unsaved.clear(); // The other tab cleared everything.
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** State kept in this browser and shared by every component that uses the same key. */
export function useStored<T>(key: string, initial: T): [T, (next: T) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key, initial));
  const set = useCallback(
    (next: T) => {
      const raw = JSON.stringify(next);
      cache.set(key, { raw, value: next });
      try {
        localStorage.setItem(key, raw);
        unsaved.delete(key);
      } catch {
        unsaved.set(key, next);
      }
      listeners.forEach((fn) => fn());
    },
    [key],
  );
  return [value, set];
}

const NONE: string[] = [];

/** A stored list of names that items can be switched in and out of. */
export function useStoredSet(key: string) {
  const [list, set] = useStored<string[]>(key, NONE);
  const toggle = (item: string) => set(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  return { list, set, toggle, clear: () => set(NONE) };
}

export const useWallet = () => useStoredSet("mapily.payments");
export const useSavedPlaces = () => useStored<Record<string, string>>("mapily.places", EMPTY);
const EMPTY: Record<string, string> = {};
