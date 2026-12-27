import { useMemo } from "react";
import { offersByPlace } from "@/lib/dine-in";
import { runsIn, useOffers } from "@/lib/offers";
import type { Place } from "@/lib/places";

/** Finds a place's offers, and what to look them up by. */
export function useOffersFor(city: string, places: Place[]) {
  const offers = useOffers();
  const offersAt = useMemo(
    () => offersByPlace((offers.data?.offers ?? []).filter((o) => runsIn(o, city)), places),
    [offers.data, city, places],
  );
  const offersFor = useMemo(() => (p: Place) => offersAt(p)[0]?.merchant, [offersAt]);
  return { offers, offersAt, offersFor };
}
