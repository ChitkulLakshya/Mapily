import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AddToCalendar } from "@/components/AddToCalendar";
import { useAlerts, useSeenOffers } from "@/hooks/use-alerts";
import { whyNot, type ListOffer, type Visit } from "@/lib/alerts";
import { downloadEvents, endingEvent, placeNames, visitEvent } from "@/lib/calendar";
import { showDay, showWhen } from "@/lib/list";
import { daysLeft, type Offer } from "@/lib/offers";

const link = "font-semibold underline underline-offset-4";
const FEW = 3;

const payWith = (o: Offer) => (o.payments.length ? `Pay with ${o.payWith ?? o.payments.join(" or ")}` : "");

const VisitRow = ({ visit: { id, entry, place, offers, missed }, ready }: { visit: Visit; ready: boolean }) => (
  <li className="border-b py-4">
    <p className="font-semibold">{showWhen(entry)}</p>
    <h3 className="break-words text-xl font-bold leading-tight">{place?.name ?? (entry.name || "A place you saved")}</h3>
    {offers.map((o) => (
      <p key={o.id} className="mt-1 break-words">
        <strong>{o.title}.</strong> {[payWith(o), o.checkFirst].filter(Boolean).join(". ")}
      </p>
    ))}
    {missed.map((o) => (
      <p key={o.id} className="mt-1 break-words">
        The offer here ({o.title}) {whyNot(o, entry.date!, showDay)}.
      </p>
    ))}
    {/* Until offers load, the event would be missing them. */}
    {ready && <AddToCalendar event={visitEvent(id, entry, place, offers)} />}
  </li>
);

const OfferRow = ({ row: { offer, places, fresh } }: { row: ListOffer }) => {
  const left = daysLeft(offer);
  const ending = endingEvent(offer, places);
  return (
    <li className="border-b py-4">
      <h3 className="break-words text-xl font-bold leading-tight">
        {placeNames(places)}
        {fresh && <span className="ml-2 inline-block rounded-full bg-turmeric px-2.5 py-0.5 align-middle text-base font-semibold text-ticket-ink">New</span>}
      </h3>
      <p className="mt-1 break-words">
        {offer.title}
        {payWith(offer) && `. ${payWith(offer)}`}
      </p>
      <p className={left !== undefined && left <= 7 ? "mt-1 font-semibold" : "mt-1 text-muted-foreground"}>
        {left === undefined
          ? (offer.checkFirst ?? "No end date given")
          : left === 0
            ? "Last day today"
            : left === 1
              ? "Ends tomorrow"
              : left <= 7
                ? `Ends in ${left} days, on ${showDay(offer.validTill!)}`
                : `Until ${showDay(offer.validTill!)}`}
      </p>
      <div className="flex flex-wrap items-center gap-x-5">
        <Link className={`${link} inline-flex min-h-10 items-center`} to={`/offers?q=${encodeURIComponent(offer.merchant)}`}>
          See the offer
        </Link>
        {ending && !!left && <AddToCalendar event={ending} label="Add end date to Google Calendar" />}
      </div>
    </li>
  );
};

/** Visits planned soon, and offers that can be used at places on the list. */
export const ComingUp = () => {
  const [seen, setSeen] = useSeenOffers();
  // What counts as new is settled when the page opens, so the labels don't vanish while it's read.
  const [before] = useState(seen);
  const { visits, running, placesWithOffers, offers, wallet, ready } = useAlerts(before);
  const [all, setAll] = useState(false);

  useEffect(() => {
    // Recent ones that have gone are kept too: an offer can drop out for an hour when a bank's page fails.
    if (offers.data) setSeen((now) => [...new Set([...offers.data.offers.map((o) => o.id), ...(now ?? [])])].slice(0, 1000));
  }, [offers.data, setSeen]);

  if (!visits.length && !running.length) return null;
  const shown = all ? running : running.slice(0, FEW);
  return (
    <>
      {visits.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold">Coming up</h2>
          <ul className="mt-2 border-t">
            {visits.map((v) => (
              <VisitRow key={v.id} visit={v} ready={ready || offers.isError} />
            ))}
          </ul>
          {visits.length > 1 && (
            <button
              type="button"
              className={`${link} mt-1 min-h-10`}
              onClick={() => downloadEvents(visits.map((v) => visitEvent(v.id, v.entry, v.place, v.offers)), "mapily-visits")}
            >
              Download all {visits.length} for any calendar
            </button>
          )}
        </section>
      )}
      {running.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold">
            {placesWithOffers === 1 ? "1 place on your list has an offer" : `${placesWithOffers} places on your list have an offer`}
            {wallet.length > 0 && " you can use"}
          </h2>
          {!wallet.length && (
            <p className="mt-1">
              <Link className={link} to="/offers">
                Pick how you pay
              </Link>{" "}
              to see only the ones your cards can use.
            </p>
          )}
          <ul className="mt-2 border-t">
            {shown.map((r) => (
              <OfferRow key={r.offer.id} row={r} />
            ))}
          </ul>
          {running.length > FEW && (
            <button type="button" className={`${link} mt-1 min-h-10`} aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${running.length} offers`}
            </button>
          )}
        </section>
      )}
    </>
  );
};
