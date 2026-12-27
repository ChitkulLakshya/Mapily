import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PersonForm } from "@/components/PersonForm";
import { PlaceRow } from "@/components/PlaceRow";
import { ShareOuting } from "@/components/ShareOuting";
import { WhoPays } from "@/components/WhoPays";
import { useList } from "@/hooks/use-list";
import { useOutings } from "@/hooks/use-outings";
import { useStored, useWallet } from "@/hooks/use-stored";
import { offersByPlace } from "@/lib/dine-in";
import { byPlan, showDay } from "@/lib/list";
import { inr, isCashback, runsIn, todayInIndia, useOffers, type Offer } from "@/lib/offers";
import { appOffers, bestOf, mayBeCapped, MOST_BILL, MOST_PEOPLE, MOST_PLACES, newId, orNames, present, put, setDetails, unpack, whoPays, type Payable, type Person } from "@/lib/outing";
import { CITIES, mapsUrl, placesQuery, useCity, type Place } from "@/lib/places";

const link = "min-h-10 font-semibold underline underline-offset-4";
const NO_OFFERS: Offer[] = [];
const JOINED: Record<string, string> = {};

const Together = () => {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { outing, kept, isKept, update, open, start, remove, choose } = useOutings();
  const [broken, setBroken] = useState(false);
  const { list, setList } = useList();
  const wallet = useWallet().list;
  const [myName, setMyName] = useStored("mapily.name", "");
  /** Which person in each outing is the one using this browser. */
  const [joined, setJoined] = useStored("mapily.joined", JOINED);
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const { city } = useCity();
  const offers = useOffers();
  const allOffers = offers.data?.offers ?? NO_OFFERS;

  useEffect(() => {
    if (hash.length < 2) return;
    let current = true;
    unpack(hash.slice(1)).then((theirs) => {
      if (!current) return;
      setBroken(!theirs);
      if (theirs) {
        open(theirs);
        setEditing(undefined);
      }
      navigate("/together", { replace: true });
    });
    return () => {
      current = false;
    };
  }, [hash, navigate, open]);

  const people = present(outing.people);
  const places = present(outing.places);
  const me = people.find((p) => p.id === joined[outing.id]);
  const day = outing.day ?? todayInIndia();
  const passed = day < todayInIndia();
  const { bill } = outing;

  const needed = CITIES.filter((c) => places.some((p) => p.city === c.id));
  const queries = useQueries({ queries: needed.map((c) => placesQuery(c.id)) });
  const loaded = needed.map((c) => c.id).filter((_, i) => queries[i].data).join();
  const onMap = useMemo(() => {
    const found = new Map<string, { place: Place; city: string; offers: Offer[] }>();
    needed.forEach((c, i) => {
      const all = queries[i].data?.places;
      if (!all) return;
      const at = offersByPlace(allOffers.filter((o) => runsIn(o, c.id)), all);
      for (const place of all) if (places.some((p) => p.id === place.id)) found.set(place.id, { place, city: c.id, offers: at(place) });
    });
    return found;
    // `loaded` stands for the query results, which are a new array each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, allOffers, outing.places]);

  const cityIds = needed.length ? needed.map((c) => c.id) : [city.id];
  const cityOffers = useMemo(() => allOffers.filter((o) => o.category === "Food & dining"), [allOffers]);
  const viaApp = whoPays(appOffers(allOffers).filter((o) => cityIds.some((c) => runsIn(o, c))), people, bill, day);
  const atPlace = new Map(places.map((p) => [p.id, whoPays(onMap.get(p.id)?.offers ?? NO_OFFERS, people, bill, day)]));

  // A place's own offers go first, to win ties: a booking app may not have the place.
  const best = bestOf<{ row: Payable; where: string; app: boolean }>([
    ...places.flatMap((p) => atPlace.get(p.id)!.map((row) => ({ row, where: p.name, app: false }))),
    ...viaApp.map((row) => ({ row, where: row.offer.merchant, app: true })),
  ]);

  const savePerson = (id: string, name: string, cards: string[]) => {
    update((o) => ({ ...o, people: put<Person>(o.people, { id, name, cards }) }));
    setEditing(undefined);
  };
  const saveMe = (name: string, cards: string[]) => {
    const id = me?.id ?? newId();
    savePerson(id, name, cards);
    setMyName(name);
    setJoined((all) => ({ ...all, [outing.id]: id }));
  };
  const details = { name: outing.name, day: outing.day, bill };
  const candidates = Object.entries(list).filter(([id, e]) => e.name && !places.some((p) => p.id === id)).sort(byPlan);
  const others = Object.values(kept).filter((o) => o.id !== outing.id);
  const label = (o: typeof outing) => o.name ?? (o.day ? showDay(o.day) : `With ${present(o.people).map((p) => p.name).join(", ") || "nobody yet"}`);

  const answer = () => {
    if (!people.length) return "Add who's coming and how they can pay.";
    if (!bill) return "Enter roughly what the bill will be.";
    if (offers.isPending) return "Reading offers…";
    if (offers.isError) return "Offers couldn't be loaded.";
    if (passed) return "That day has passed. Pick another one.";
    if (!best) return "No card here takes a sure amount off this bill. Any offers to ask about are below.";
    const { row: { offer, saving, payers }, where, app } = best;
    const who = !offer.payments.length && payers.length === people.length ? "Anyone" : orNames(payers);
    return `${who} should pay: ${inr(saving!.amount)} ${isCashback(offer) ? "cashback" : "off"} ${app ? `through ${where}` : `at ${where}`}.`;
  };
  const total = best && bill ? bill - best.row.saving!.amount : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl sm:text-6xl">Whose card should pay?</h1>
      <p className="mt-4 text-xl">Add who's coming and the places you're thinking of. Mapily finds the card that takes the most off.</p>
      {broken && (
        <p role="alert" className="mt-4 rounded-lg border border-chilli p-3 font-semibold">
          That link couldn't be opened. It may have been cut short, so ask for it again.
        </p>
      )}

      {!me && people.length > 0 && editing !== "me" && (
        <div className="mt-6 rounded-xl bg-turmeric p-5 text-ticket-ink">
          <p className="text-lg font-bold">{people.map((p) => p.name).join(", ")} {people.length === 1 ? "is" : "are"} in this plan. Are you coming?</p>
          <button type="button" className={link} onClick={() => setEditing("me")}>
            Add yourself
          </button>
        </div>
      )}

      <section aria-label="The plan" className="mt-6 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3 sm:p-5">
        <label className="grid gap-1 font-medium">
          Plan
          <input className="field w-full" maxLength={80} placeholder="Friday dinner" value={outing.name ?? ""} onChange={(e) => update((o) => setDetails(o, { ...details, name: e.target.value || undefined }))} />
        </label>
        <label className="grid gap-1 font-medium">
          Day, if not today
          <input type="date" className="field w-full" value={outing.day ?? ""} onChange={(e) => update((o) => setDetails(o, { ...details, day: e.target.value || undefined }))} />
        </label>
        <label className="grid gap-1 font-medium">
          Whole bill, in ₹
          <input
            inputMode="numeric"
            className="field w-full"
            placeholder="4000"
            value={bill ?? ""}
            onChange={(e) => update((o) => setDetails(o, { ...details, bill: Math.min(Number(e.target.value.replace(/\D/g, "")), MOST_BILL) || undefined }))}
          />
        </label>
        <div role="status" className="border-t pt-4 sm:col-span-3">
          <p className="break-words text-2xl font-bold leading-tight">{answer()}</p>
          {best && people.length > 0 && bill && !passed && (
            <p className="mt-2">
              With {best.row.offer.payWith ?? (best.row.offer.payments.join(" or ") || "any payment")}.{" "}
              {isCashback(best.row.offer) ? `After the cashback, that's ${inr(total)}` : `That leaves ${inr(total)}`}
              {people.length > 1 && `, or about ${inr(Math.ceil(total / people.length))} each`}.
              {best.app && ` Check that your restaurant is on ${best.where}.`}
              {mayBeCapped(best.row.offer) && " The bank may cap this, so check the terms."}
            </p>
          )}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Who's coming</h2>
        {people.length > 0 && (
          <ul className="mt-2 border-t">
            {people.map((p) =>
              editing === p.id ? (
                <li key={p.id} className="border-b pb-4">
                  <PersonForm you={p === me} name={p.name} cards={p.cards} offers={cityOffers} onSave={(n, c) => (p === me ? saveMe(n, c) : savePerson(p.id, n, c))} onCancel={() => setEditing(undefined)} />
                </li>
              ) : (
                <li key={p.id} className="flex flex-wrap items-center gap-x-5 border-b py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <h3 className="break-words text-xl font-bold leading-tight">
                      {p.name}
                      {p === me && " (you)"}
                    </h3>
                    <p className="break-words text-muted-foreground">{p.cards.join(", ") || "No cards picked"}</p>
                  </div>
                  <button type="button" className={link} aria-label={`Edit ${p.name}`} onClick={() => setEditing(p.id)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className={link}
                    aria-label={`Remove ${p.name}`}
                    onClick={() => update((o) => ({ ...o, people: put<Person>(o.people, { id: p.id, name: p.name, cards: [], gone: true }) }))}
                  >
                    Remove
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        {editing === "me" || (!me && !people.length) ? (
          <PersonForm key={outing.id} you name={myName} cards={wallet} offers={cityOffers} onSave={saveMe} onCancel={people.length ? () => setEditing(undefined) : undefined} />
        ) : editing === "friend" ? (
          <PersonForm key="friend" you={false} offers={cityOffers} onSave={(n, c) => savePerson(newId(), n, c)} onCancel={() => setEditing(undefined)} />
        ) : (
          people.length < MOST_PEOPLE && (
            <button type="button" className={`${link} mt-2`} onClick={() => setEditing(me ? "friend" : "me")}>
              {me ? "Add a friend yourself" : "Add yourself"}
            </button>
          )
        )}
      </section>

      {people.length > 0 && (
        <section className="mt-8 rounded-xl border bg-card p-5">
          <h2 className="text-2xl font-bold">{me && people.length > 1 ? "Send it to the group" : "Invite your friends"}</h2>
          <p className="mb-4 mt-2">
            Friends open the link, add how they can pay, and send it back. Opening their link adds them here. After any change, send it
            again so everyone has the latest.
          </p>
          <ShareOuting outing={outing} />
          <p className="mt-4 text-muted-foreground">
            The plan is inside the link, not on a server. Anyone who has the link can see the names, bank and card names, and places in it.
          </p>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Places</h2>
        {!places.length && <p className="mt-1">Nothing picked yet.</p>}
        {queries.some((q) => q.isError) && (
          <p className="mt-2">
            Some places couldn't be loaded.{" "}
            <button type="button" className={link} onClick={() => queries.forEach((q) => q.isError && q.refetch())}>
              Try again
            </button>
          </p>
        )}
        <ul className="mt-2 border-t empty:border-0">
          {places.map((p) => {
            const known = onMap.get(p.id);
            const rows = atPlace.get(p.id)!;
            const drop = (
              <button
                type="button"
                className={link}
                aria-label={`Take ${p.name} off this plan`}
                onClick={() => update((o) => ({ ...o, places: put(o.places, { ...p, gone: true }) }))}
              >
                Take off this plan
              </button>
            );
            if (known)
              return (
                <PlaceRow key={p.id} place={known.place} city={known.city} offersFor={known.offers[0]?.merchant}>
                  {rows.length > 0 && <WhoPays rows={rows} people={people.length} />}
                  {!rows.length && people.length > 0 && offers.data && (
                    <p className="mt-1 text-muted-foreground">{known.offers.length ? "Nobody's card works with the offer here that day." : "No offer of its own."}</p>
                  )}
                  {drop}
                </PlaceRow>
              );
            const href = p.url ?? (p.lat !== undefined && p.lng !== undefined ? mapsUrl({ ...p, lat: p.lat, lng: p.lng }) : undefined);
            const now = new Date().toISOString();
            return (
              <li key={p.id} className="border-b py-4 pl-3 pr-1">
                <h3 className="break-words text-xl font-bold leading-tight">{p.name}</h3>
                <div className="flex flex-wrap items-center gap-x-5">
                  {href && (
                    <a href={href} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex items-center`}>
                      Open in Google Maps
                    </a>
                  )}
                  {!list[p.id] && (
                    <button
                      type="button"
                      className={link}
                      onClick={() => {
                        const { name, city, url, lat, lng } = p;
                        setList((all) => ({ ...all, [p.id]: { name, city, url, lat, lng, status: "want", added: now, updated: now } }));
                        toast(`Added ${name} to your list`);
                      }}
                    >
                      Add to my list
                    </button>
                  )}
                  {drop}
                </div>
              </li>
            );
          })}
        </ul>
        {candidates.length > 0 && places.length < MOST_PLACES ? (
          <>
            <button type="button" className={`${link} mt-2`} aria-expanded={adding} onClick={() => setAdding(!adding)}>
              {adding ? "Done adding" : "Add places from my list"}
            </button>
            {adding && (
              <div className="mt-2 flex flex-wrap gap-2">
                {candidates.map(([id, e]) => (
                  <button
                    key={id}
                    type="button"
                    className="chip max-w-full"
                    onClick={() => update((o) => ({ ...o, places: put(o.places, { id, name: e.name, city: e.city, url: e.url, lat: e.lat, lng: e.lng }) }))}
                  >
                    <span className="truncate">+ {e.name}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          places.length < MOST_PLACES && (
            <p className="mt-2">
              Tap the heart on{" "}
              <Link to="/places" className="font-semibold underline underline-offset-4">
                places to eat
              </Link>{" "}
              to put them on your list, then add them here.
            </p>
          )
        )}
      </section>

      {viaApp.length > 0 && !passed && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold">Through a booking app</h2>
          <p className="mt-1">These work at restaurants on that app. Check yours is there before you go.</p>
          <WhoPays rows={viaApp} people={people.length} app />
        </section>
      )}

      {(isKept || others.length > 0) && (
        <section className="mt-10 border-t pt-4">
          <h2 className="text-2xl font-bold">Your plans</h2>
          <ul>
            {others.map((o) => (
              <li key={o.id}>
                <button type="button" className={`${link} max-w-full break-words text-left`} onClick={() => { choose(o.id); setEditing(undefined); window.scrollTo(0, 0); }}>
                  Open: {label(o)}
                </button>
              </li>
            ))}
          </ul>
          {isKept && (
            <div className="flex flex-wrap gap-x-5">
              <button type="button" className={link} onClick={() => { start(); setEditing(undefined); window.scrollTo(0, 0); }}>
                Start a new plan
              </button>
              <button
                type="button"
                className={link}
                onClick={() => {
                  remove();
                  setEditing(undefined);
                  toast("Plan deleted from this device", { action: { label: "Undo", onClick: () => open(outing) } });
                }}
              >
                Delete this plan
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default Together;
