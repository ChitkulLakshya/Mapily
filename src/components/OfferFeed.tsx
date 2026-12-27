import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useWallet } from "@/hooks/use-stored";
import { feedLinks } from "@/lib/calendar";
import { useCity } from "@/lib/places";

const link = "inline-flex min-h-10 items-center font-semibold underline underline-offset-4";

/** A calendar that keeps itself up to date with when food offers end. */
export const OfferFeed = () => {
  const wallet = useWallet().list;
  const { city } = useCity();
  const urls = feedLinks(window.location.host, wallet, city.id);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(urls.web);
      toast("Calendar link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };
  return (
    <section className="mt-12 rounded-xl border bg-card p-5" aria-labelledby="offer-feed">
      <h2 id="offer-feed" className="text-2xl font-bold">
        Offer end dates in your calendar
      </h2>
      <p className="mt-3">
        Subscribe once, and the last day of each food offer in {city.name} shows up in your calendar. New offers are added by
        themselves, though Google can take a day to pick them up.
      </p>
      <p className="mt-3">
        {wallet.length ? (
          <>
            Covers what you pay with: {wallet.join(", ")}. If you change that, subscribe again.
          </>
        ) : (
          <>
            Covers every bank's food offers.{" "}
            <Link className="font-semibold underline underline-offset-4" to="/offers">
              Pick how you pay
            </Link>{" "}
            first to get only yours.
          </>
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-5">
        <a className={link} href={urls.google} target="_blank" rel="noopener noreferrer">
          Subscribe in Google Calendar
        </a>
        <a className={link} href={urls.app}>
          Apple or Outlook
        </a>
        <button type="button" className={link} onClick={copy}>
          Copy link
        </button>
      </div>
      <p className="mt-2 text-muted-foreground">
        To be alerted, turn on notifications for this calendar in your calendar app. The link holds your city
        {wallet.length > 0 && " and the bank and card names above"}, never your list.
      </p>
    </section>
  );
};
