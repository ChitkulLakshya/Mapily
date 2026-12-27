import { useCallback, useMemo } from "react";
import { placesWithDineIn } from "@/lib/dine-in";
import { brandOfPlace, needsNewCard, runsIn, useOffers } from "@/lib/offers";
import type { Place } from "@/lib/places";

/** Finds what to look a place's offers up by, for places that have any. */
export function useOffersFor(city: string, places: Place[]) {
  const offers = useOffers();
  const here = useMemo(() => (offers.data?.offers ?? []).filter((o) => runsIn(o, city)), [offers.data, city]);
  const brands = useMemo(() => new Set(here.filter((o) => !needsNewCard(o.title)).map((o) => o.merchant)), [here]);
  const dineIn = useMemo(() => placesWithDineIn(here, places), [here, places]);
  const offersFor = useCallback(
    (p: Place) => {
      const brand = brandOfPlace(p.name);
      return brand && brands.has(brand) ? brand : dineIn.get(p.id)?.[0].merchant;
    },
    [brands, dineIn],
  );
  return { offers, offersFor };
}
