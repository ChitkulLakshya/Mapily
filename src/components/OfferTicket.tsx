import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ago, daysLeft, headline, inr, isCashback, needsNewCard, type Category, type Offer, type Saving } from "@/lib/offers";
import { cn } from "@/lib/utils";

const PAPER: Record<Category, string> = {
  "Food & dining": "bg-ticket-food",
  Groceries: "bg-ticket-grocery",
  Shopping: "bg-ticket-shop",
  Electronics: "bg-ticket-shop",
  Travel: "bg-ticket-travel",
  Entertainment: "bg-ticket-other",
  Health: "bg-ticket-grocery",
  Other: "bg-ticket-other",
};

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function expiryText(offer: Offer): { text: string; soon: boolean } {
  const left = daysLeft(offer);
  if (left === undefined) return { text: "No end date given", soon: false };
  if (left === 0) return { text: "Last day today", soon: true };
  if (left <= 3) return { text: left === 1 ? "Ends tomorrow" : `${left} days left`, soon: true };
  return { text: `Until ${date.format(new Date(offer.validTill!))}`, soon: false };
}

const CopyCode = ({ code }: { code: string }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast.error(`Couldn't copy. The code is ${code}`);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={done ? `Copied ${code}` : `Copy code ${code}`}
      className="inline-flex min-h-10 items-center gap-2 rounded-md bg-ticket-ink px-3 font-mono text-base font-medium text-white hover:bg-ticket-ink/85"
    >
      {code}
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
    </button>
  );
};

interface Props {
  offer: Offer;
  /** What it takes off the bill being worked out, when there is one. */
  saving?: Saving;
  bill?: number;
}

export const OfferTicket = ({ offer, saving, bill }: Props) => {
  const { big, small } =
    bill && saving?.amount && !saving.atMost
      ? { big: inr(saving.amount), small: `${isCashback(offer) ? "back on" : "off"} ${inr(bill)}` }
      : headline(offer);
  const { percent, cap, min, upTo, partOnly } = offer.discount;
  const limits = [
    offer.checkFirst,
    min && `On ${inr(min)} or more`,
    offer.onlyOn && `Only on ${offer.onlyOn}`,
    needsNewCard(offer.title) && "Only when you take out a new card",
    partOnly && "Not off the whole bill",
    offer.termsUnread && "Conditions couldn't be read, so check the terms",
    percent !== undefined && !cap && !upTo && !partOnly && !offer.termsUnread && !offer.checkFirst && "The bank may cap this, so check the terms",
  ].filter(Boolean);
  const expiry = expiryText(offer);
  return (
    <article className={cn("ticket h-full", PAPER[offer.category])}>
      <div className="ticket-stub flex flex-col items-center justify-center px-2 py-5 text-center">
        <span className={cn("display", big.length > 5 ? "text-3xl" : "text-4xl")}>{big}</span>
        <span className="mt-1.5 text-base leading-tight">{small}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-2 p-4 pl-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-xl font-bold leading-tight">{offer.merchant}</h3>
          <span className={cn("text-base", expiry.soon && "font-bold")}>{expiry.text}</span>
        </div>
        <p className="line-clamp-3 break-words leading-snug">{offer.title}</p>
        {bill !== undefined && saving !== undefined && saving.short > 0 && (
          <p className="font-semibold">Add {inr(saving.short)} more to your bill to use this</p>
        )}
        {limits.length > 0 && <p className="text-base font-semibold">{limits.join(" · ")}</p>}
        {offer.payments.length > 0 && <p className="text-base">Pay with {offer.payWith ?? offer.payments.join(" or ")}</p>}
        {offer.terms && (
          <details className="text-base">
            <summary className="w-fit cursor-pointer py-1 font-semibold underline underline-offset-4">Conditions</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {offer.terms.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        )}
        {offer.otherCode && <p className="text-base">The bank's page gives two codes. If one fails, try the other.</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          {offer.code && <CopyCode code={offer.code} />}
          {offer.otherCode && <CopyCode code={offer.otherCode} />}
          <a
            href={offer.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1.5 text-base font-semibold underline underline-offset-4"
          >
            Terms at {offer.sourceName}
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
          </a>
        </div>
        <p className="text-sm">Read {ago(offer.fetchedAt)}</p>
      </div>
    </article>
  );
};

export const TicketSkeleton = () => <div className="h-48 animate-pulse rounded-lg bg-muted" aria-hidden />;
