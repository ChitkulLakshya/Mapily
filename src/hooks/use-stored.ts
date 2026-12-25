import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, initial: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage can be blocked; the choice then lasts until the page closes.
    raw = cache.get(key)?.raw ?? null;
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
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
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
      } catch {
        // See read().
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
  return { list, toggle, clear: () => set(NONE) };
}

export const useWallet = () => useStoredSet("mapily.payments");
export const useSavedPlaces = () => useStored<Record<string, string>>("mapily.places", EMPTY);
const EMPTY: Record<string, string> = {};
