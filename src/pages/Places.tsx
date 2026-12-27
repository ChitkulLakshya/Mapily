import { Dices, List, LocateFixed, Map as MapIcon, Search } from "lucide-react";
import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { PlaceRow } from "@/components/PlaceRow";
import { brandOfPlace, needsNewCard, runsIn, useOffers } from "@/lib/offers";
import { placesWithDineIn } from "@/lib/dine-in";
import { CATEGORIES, distanceKm, kindLabel, useCity, usePlaces, type Place } from "@/lib/places";
import { cn } from "@/lib/utils";

const PlacesMap = lazy(() => import("@/components/PlacesMap"));
const PAGE = 30;

const Places = () => {
  const { category } = useParams();
  const { city } = useCity();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = usePlaces(city.id);
  const offers = useOffers();
  const q = params.get("q") ?? "";
  const area = params.get("area") ?? "";
  const search = useDeferredValue(q);
  const dealsOnly = params.get("offers") === "1";

  const [me, setMe] = useState<[number, number]>();
  const [locating, setLocating] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [active, setActive] = useState<string>();
  const [showMap, setShowMap] = useState(false);

  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });

  const all = useMemo(() => query.data?.places ?? [], [query.data]);
  const areas = useMemo(() => {
    const n = new Map<string, number>();
    all.forEach((p) => p.area && n.set(p.area, (n.get(p.area) ?? 0) + 1));
    return [...n].sort(([a], [b]) => a.localeCompare(b));
  }, [all]);

  const withOffers = useMemo(
    () => new Set(offers.data?.offers.filter((o) => runsIn(o, city.id) && !needsNewCard(o.title)).map((o) => o.merchant)),
    [offers.data, city.id],
  );

  const dineIn = useMemo(() => placesWithDineIn((offers.data?.offers ?? []).filter((o) => runsIn(o, city.id)), all), [offers.data, city.id, all]);
  /** What to look a place's offers up by, when it has any. */
  const offersFor = useCallback(
    (p: Place) => {
      const brand = brandOfPlace(p.name);
      return brand && withOffers.has(brand) ? brand : dineIn.get(p.id)?.[0].merchant;
    },
    [withOffers, dineIn],
  );

  // Until offers arrive, "no places have one" would be wrong.
  const waiting = query.isLoading || (dealsOnly && offers.isPending);
  const offersFailed = dealsOnly && offers.isError;

  const found = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const list = all.filter((p) => {
      if (category && p.category !== category) return false;
      if (area && p.area !== area) return false;
      if (dealsOnly && !offersFor(p)) return false;
      const text = `${p.name} ${p.area ?? ""} ${p.address ?? ""} ${kindLabel(p.kind)} ${p.category}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    if (me) {
      const at = new Map(list.map((p) => [p.id, distanceKm(me, [p.lat, p.lng])]));
      return list.sort((a, b) => at.get(a.id)! - at.get(b.id)!);
    }
    // Names that match come before addresses that match.
    if (words.length) {
      const inName = (p: Place) => Number(words.every((w) => p.name.toLowerCase().includes(w)));
      return list.sort((a, b) => inName(b) - inName(a));
    }
    return list;
  }, [all, category, area, search, me, dealsOnly, offersFor]);

  useEffect(() => {
    setLimit(PAGE);
    setActive(undefined);
  }, [found]);
  // A location or area belongs to the city it was chosen in.
  const cityNow = useRef(city.id);
  /** Goes up with each request and city change, so a late answer to an old request is ignored. */
  const locateRequest = useRef(0);
  useEffect(() => {
    if (cityNow.current === city.id) return;
    cityNow.current = city.id;
    locateRequest.current++;
    setMe(undefined);
    setLocating(false);
    setParams((p) => {
      p.delete("area");
      return p;
    }, { replace: true });
  }, [city.id, setParams]);

  const locate = () => {
    if (me) return setMe(undefined);
    if (!navigator.geolocation) return void toast.error("This browser can't share your location");
    setLocating(true);
    const request = ++locateRequest.current;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locateRequest.current) return;
        setLocating(false);
        const here: [number, number] = [coords.latitude, coords.longitude];
        if (distanceKm(here, city.centre) > 60) return void toast.error(`You seem to be outside ${city.name}`);
        setMe(here);
      },
      () => {
        if (request !== locateRequest.current) return;
        setLocating(false);
        toast.error("Your location isn't available. Allow it in your browser, or pick an area instead.");
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const reveal = useCallback(
    (id: string) => {
      const at = found.findIndex((p) => p.id === id);
      if (at < 0) return;
      setLimit((n) => Math.max(n, at + 5));
      setActive(id);
      setShowMap(false);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.getElementById(`place-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" })),
      );
    },
    [found],
  );

  const surprise = () => {
    // Near you, stay within walking or a short ride; otherwise anywhere in the results.
    const pool = me ? found.slice(0, 40) : found;
    const p = pool[Math.floor(Math.random() * pool.length)];
    if (p) reveal(p.id);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl sm:text-6xl">
        {category ?? "Places to eat"} <span className="text-muted-foreground">in {city.name}</span>
      </h1>

      <nav aria-label="Kinds of place" className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {[undefined, ...CATEGORIES.map((c) => c.name)].map((name) => (
          <button
            key={name ?? "all"}
            type="button"
            className="chip"
            aria-pressed={category === name}
            onClick={() => navigate({ pathname: name ? `/places/${encodeURIComponent(name)}` : "/places", search: params.toString() })}
          >
            {name ?? "All"}
          </button>
        ))}
      </nav>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_14rem_auto_auto]">
        <div className="relative max-sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" aria-hidden />
          <input type="search" value={q} onChange={(e) => set("q", e.target.value)} aria-label="Search places" placeholder="Name, dish or street" className="field w-full pl-10" />
        </div>
        <select aria-label="Area" value={area} onChange={(e) => set("area", e.target.value)} className="field max-sm:col-span-2">
          <option value="">Every area</option>
          {areas.map(([name, n]) => (
            <option key={name} value={name}>
              {name} ({n})
            </option>
          ))}
        </select>
        <button type="button" className="chip h-11 justify-center rounded-lg" aria-pressed={!!me} onClick={locate} disabled={locating}>
          <LocateFixed className="h-4 w-4" aria-hidden /> {locating ? "Finding you…" : "Near me"}
        </button>
        <button type="button" className="chip h-11 justify-center rounded-lg" onClick={surprise} disabled={!found.length}>
          <Dices className="h-4 w-4" aria-hidden /> Pick one for me
        </button>
      </div>

      <label className="mt-2 flex min-h-10 w-fit cursor-pointer items-center gap-2">
        <input type="checkbox" checked={dealsOnly} onChange={(e) => set("offers", e.target.checked ? "1" : "")} className="h-5 w-5 accent-[hsl(var(--primary))]" />
        Only show places with their own offer
      </label>

      {query.isError && (
        <p className="mt-8">
          Places couldn't be loaded.{" "}
          <button type="button" className="min-h-10 font-semibold underline underline-offset-4" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className={cn(showMap && "max-lg:hidden")}>
          <p className="text-muted-foreground" role="status">
            {waiting ? (query.isLoading ? "Loading places…" : "Checking which places have offers…") : offersFailed ? "" : `${found.length.toLocaleString("en-IN")} places${me ? ", nearest first" : ""}`}
          </p>
          <ul className="mt-2 border-t">
            {waiting && Array.from({ length: 6 }, (_, i) => <li key={i} className="my-3 h-24 animate-pulse rounded-lg bg-muted" />)}
            {found.slice(0, limit).map((p) => (
              <PlaceRow
                key={p.id}
                place={p}
                city={city.id}
                km={me && distanceKm(me, [p.lat, p.lng])}
                offersFor={offersFor(p)}
                active={active === p.id}
                onFocus={() => setActive(p.id)}
              />
            ))}
          </ul>
          {found.length > limit && (
            <button type="button" className="chip mt-4 h-12 w-full justify-center rounded-lg" onClick={() => setLimit((n) => n + PAGE)}>
              Show more
            </button>
          )}
          {offersFailed && (
            <p className="py-6">
              Offers couldn't be loaded, so places can't be matched to them.{" "}
              <button type="button" className="min-h-10 font-semibold underline underline-offset-4" onClick={() => offers.refetch()}>
                Try again
              </button>
            </p>
          )}
          {query.data && !waiting && !offersFailed && !found.length && (
            <div className="py-12 text-center">
              <p className="text-xl font-bold">No places match</p>
              <button type="button" className="mt-2 min-h-10 font-semibold underline underline-offset-4" onClick={() => navigate("/places")}>
                Clear search and filters
              </button>
            </div>
          )}
        </div>
        <div className={cn("h-[calc(100dvh-13rem)] overflow-hidden rounded-xl border lg:sticky lg:top-20 lg:h-[calc(100dvh-6rem)]", !showMap && "max-lg:hidden")}>
          <Suspense fallback={<div className="h-full animate-pulse bg-muted" />}>
            <PlacesMap places={found} centre={city.centre} activeId={active} me={me} onPick={reveal} />
          </Suspense>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowMap(!showMap)}
        className="fixed bottom-20 left-1/2 z-30 inline-flex h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-turmeric px-5 font-bold text-ticket-ink shadow-lg md:bottom-6 lg:hidden"
      >
        {showMap ? <List className="h-5 w-5" aria-hidden /> : <MapIcon className="h-5 w-5" aria-hidden />}
        {showMap ? "List" : "Map"}
      </button>
    </div>
  );
};

export default Places;
