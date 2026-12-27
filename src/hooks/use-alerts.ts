import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { useList } from "@/hooks/use-list";
import { useStored, useWallet } from "@/hooks/use-stored";
import { alertsFor } from "@/lib/alerts";
import { todayInIndia, useOffers } from "@/lib/offers";
import { CITIES, placesQuery } from "@/lib/places";

/** Offers someone has already been shown for their list. */
export const useSeenOffers = () => useStored<string[] | null>("mapily.seenOffers", null);

/** Visits coming up and offers at listed places. Loads only the cities the list has places in. */
export function useAlerts(seen: string[] | null) {
  const { list } = useList();
  const wallet = useWallet().list;
  const offers = useOffers();
  const needed = CITIES.filter((c) => Object.values(list).some((e) => e.city === c.id));
  const queries = useQueries({ queries: needed.map((c) => placesQuery(c.id)) });
  const loaded = needed.flatMap((c, i) => (queries[i].data ? [{ city: c.id, places: queries[i].data.places }] : []));
  const key = loaded.map((c) => c.city).join();
  const today = todayInIndia();
  const alerts = useMemo(
    () => alertsFor(list, loaded, offers.data?.offers ?? [], wallet, today, seen ?? undefined),
    // `loaded` is a new array each time, but only changes with the cities in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, key, offers.data, wallet, today, seen],
  );
  return { ...alerts, offers, wallet, ready: !!offers.data && queries.every((q) => q.data) };
}
