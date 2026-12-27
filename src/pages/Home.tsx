import { ArrowRight, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { OfferTicket, TicketSkeleton } from "@/components/OfferTicket";
import { SourceNote } from "@/components/SourceNote";
import { daysLeft, runsIn, useOffers, type Offer } from "@/lib/offers";
import { CATEGORIES, useCity, usePlaces } from "@/lib/places";
import { useAlerts, useSeenOffers } from "@/hooks/use-alerts";
import { useIsMobile } from "@/hooks/use-mobile";
import { showWhen } from "@/lib/list";

/** One offer per brand: food, then groceries, soonest to end first, preferring ones with a figure on them. */
function pickOffers(offers: Offer[]): Offer[] {
  const figure = ({ discount: d }: Offer) => (d.percent ?? d.flat ?? d.cap) !== undefined;
  const value = (o: Offer) => (o.category === "Food & dining" ? 0 : o.category === "Groceries" ? 4000 : 8000) + (figure(o) ? 0 : 1000);
  const sorted = [...offers].sort((a, b) => value(a) + (daysLeft(a) ?? 400) - value(b) - (daysLeft(b) ?? 400));
  return sorted.filter((o, i) => sorted.findIndex((x) => x.merchant === o.merchant) === i).slice(0, 4);
}

/** One line about someone's list, when there's something to say. */
const ListAlert = () => {
  const [seen] = useSeenOffers();
  const { visits: [next], running, placesWithOffers: n } = useAlerts(seen);
  const fresh = running.filter((r) => r.fresh).length;
  const parts = [
    next && `${next.place?.name ?? (next.entry.name || "A place you saved")}, ${showWhen(next.entry)}`,
    n > 0 && `${n} ${n === 1 ? "place on your list has" : "places on your list have"} an offer`,
    fresh > 0 && `${fresh} new`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <div className="border-b bg-turmeric text-ticket-ink">
      <Link to="/saved" className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-4 px-4 py-3 text-lg font-semibold sm:px-6">
        <span className="min-w-0 break-words">{parts.join(" · ")}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 underline underline-offset-4">
          My list <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>
    </div>
  );
};

const Home = () => {
  const navigate = useNavigate();
  const { city } = useCity();
  const places = usePlaces(city.id);
  const offers = useOffers();
  const isMobile = useIsMobile();
  const [q, setQ] = useState("");
  const current = (offers.data?.offers ?? []).filter((o) => runsIn(o, city.id));
  const picks = pickOffers(current);
  const count = (name: string) => places.data?.places.filter((p) => p.category === name).length;

  return (
    <>
      <section className="relative isolate overflow-hidden bg-[hsl(281_42%_10%)] text-white">
        <img src="/images/restaurants.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <iframe
          key={isMobile ? "phone" : "desktop"}
          src={`https://player.vimeo.com/video/${isMobile ? "1144243656" : "1129096003"}?background=1&autoplay=1&loop=1&muted=1&dnt=1`}
          title="Background video"
          aria-hidden
          tabIndex={-1}
          loading="lazy"
          allow="autoplay"
          className="pointer-events-none absolute left-1/2 top-1/2 -z-20 h-full min-h-[56.25vw] w-full min-w-[178vh] -translate-x-1/2 -translate-y-1/2 border-0 motion-reduce:hidden"
        />
        <div className="absolute inset-0 -z-10 bg-[hsl(281_42%_8%/0.72)]" />
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <h1 className="display max-w-3xl text-6xl sm:text-8xl">Eat out. Pay less.</h1>
          <p className="mt-5 max-w-xl text-xl leading-snug sm:text-2xl">
            Card offers read straight from the banks
            {places.data ? `, and ${places.data.places.length.toLocaleString("en-IN")} places to eat in ${city.name}` : ""}.
          </p>
          <form
            role="search"
            className="mt-8 flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(q.trim() ? `/places?q=${encodeURIComponent(q.trim())}` : "/places");
            }}
          >
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={`Search places in ${city.name}`}
              placeholder="Biryani, a café, an area…"
              className="h-14 min-w-0 flex-1 rounded-lg bg-white px-4 text-lg text-[hsl(281_42%_13%)] placeholder:text-[hsl(280_10%_40%)]"
            />
            <button type="submit" className="inline-flex h-14 items-center gap-2 rounded-lg bg-turmeric px-5 text-lg font-bold text-ticket-ink hover:brightness-95">
              <Search className="h-5 w-5" aria-hidden />
              <span className="max-sm:sr-only">Search</span>
            </button>
          </form>
        </div>
      </section>

      <ListAlert />

      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 className="display text-4xl sm:text-5xl">Food offers running now</h2>
          <Link to="/offers?in=Everything" className="inline-flex min-h-10 items-center gap-1.5 font-semibold underline underline-offset-4">
            {current.length ? `See all ${current.length}` : "Open offers"} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <SourceNote query={offers} className="mt-2" />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {offers.isPending && Array.from({ length: 4 }, (_, i) => <TicketSkeleton key={i} />)}
          {picks.map((o) => (
            <OfferTicket key={o.id} offer={o} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <h2 className="display text-4xl sm:text-5xl">What are you after?</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIES.map((c) => (
            <Link
              key={c.name}
              to={`/places/${encodeURIComponent(c.name)}`}
              className="group relative isolate flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-xl bg-[hsl(281_42%_16%)] p-4 text-white"
            >
              {c.image && (
                <img
                  src={c.image}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[hsl(281_42%_8%/0.9)] to-[hsl(281_42%_8%/0.1)]" />
              <span className="text-xl font-bold leading-tight">{c.name}</span>
              <span className="min-h-6 text-base">{count(c.name)?.toLocaleString("en-IN")}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
};

export default Home;
