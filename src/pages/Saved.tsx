import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ComingUp } from "@/components/ComingUp";
import { ListRow } from "@/components/ListRow";
import { ListTools } from "@/components/ListTools";
import { OfferFeed } from "@/components/OfferFeed";
import { useList } from "@/hooks/use-list";
import { useOffersFor } from "@/hooks/use-offers-for";
import { useWallet } from "@/hooks/use-stored";
import { worksOn } from "@/lib/alerts";
import { canPay } from "@/lib/offers";
import { byPlan, type Entry, type Status } from "@/lib/list";
import { CITIES, useCity, usePlaces, type Place } from "@/lib/places";

type Item = [string, Entry];
const NO_PLACES: Place[] = [];

const CityList = ({ city, name, items }: { city: string; name: string; items: Item[] }) => {
  const query = usePlaces(city);
  const { setCity } = useCity();
  const places = query.data?.places ?? NO_PLACES;
  const { offersAt, offersFor } = useOffersFor(city, places);
  const wallet = useWallet().list;
  const usable = (p: Place, day: string) => offersAt(p).filter((o) => worksOn(o, day) && canPay(o, wallet.length ? wallet : o.payments));
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-2xl font-bold">{name}</h2>
        {items.some(([id]) => byId.has(id)) && (
          <Link to="/places?mine=1" onClick={() => setCity(city)} className="inline-flex min-h-10 items-center font-semibold underline underline-offset-4">
            See these on the map
          </Link>
        )}
      </div>
      {query.isError && (
        <p className="mt-3">
          Details for these places couldn't be loaded.{" "}
          <button type="button" className="min-h-10 font-semibold underline underline-offset-4" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      )}
      <ul className="mt-2 border-t">
        {query.isPending ? (
          <li className="my-3 h-24 animate-pulse rounded-lg bg-muted" />
        ) : (
          items.map(([id, entry]) => {
            const place = byId.get(id);
            return <ListRow key={id} id={id} entry={entry} place={place} unlisted={query.isSuccess} offersFor={place && offersFor(place)} offers={place && entry.date ? usable(place, entry.date) : undefined} />;
          })
        )}
      </ul>
    </section>
  );
};

const Saved = () => {
  const { list } = useList();
  const [only, setOnly] = useState<Status>();
  const all = Object.entries(list);
  const ids = all.filter(([, e]) => !only || e.status === only).map(([id]) => id);
  // Sorted again only when places come or go, so a row stays put while its date is being changed.
  const key = ids.join("\n");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const order = useMemo(() => ids.map((id): Item => [id, list[id]]).sort(byPlan).map(([id]) => id), [key]);
  const shown = order.map((id): Item => [id, list[id]]);
  const elsewhere = shown.filter(([, e]) => !CITIES.some((c) => c.id === e.city));
  const filters: [Status | undefined, string][] = [[undefined, "All"], ["want", "Want to go"], ["been", "Been"]];
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1 className="display text-5xl sm:text-6xl">My list</h1>
        {all.length > 0 && (
          <Link to="/together" className="inline-flex min-h-10 items-center font-semibold underline underline-offset-4">
            Plan with friends
          </Link>
        )}
      </div>
      {all.length ? (
        <>
          <ComingUp />
          <h2 className="sr-only">All places</h2>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Show">
            {filters.map(([status, label]) => (
              <button key={label} type="button" className="chip" aria-pressed={only === status} onClick={() => setOnly(status)}>
                {label} {all.filter(([, e]) => !status || e.status === status).length}
              </button>
            ))}
          </div>
          {!shown.length && <p className="mt-6 text-xl">{only === "been" ? "Nowhere marked as been yet." : "Nothing left that you want to go to."}</p>}
          {CITIES.map((c) => ({ ...c, items: shown.filter(([, e]) => e.city === c.id) }))
            .filter((c) => c.items.length)
            .map((c) => <CityList key={c.id} city={c.id} name={c.name} items={c.items} />)}
          {elsewhere.length > 0 && (
            <section className="mt-8">
              <h2 className="text-2xl font-bold">Other places</h2>
              <ul className="mt-2 border-t">
                {elsewhere.map(([id, entry]) => (
                  <ListRow key={id} id={id} entry={entry} unlisted />
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <p className="mt-6 text-xl">
          Nothing here yet. Tap the heart on any{" "}
          <Link to="/places" className="font-semibold underline underline-offset-4">
            place to eat
          </Link>{" "}
          to add it, or bring in the places you've saved on Google Maps.
        </p>
      )}
      <OfferFeed />
      <ListTools />
    </div>
  );
};

export default Saved;
