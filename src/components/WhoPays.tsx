import { inr, isCashback } from "@/lib/offers";
import { isSure, mayBeCapped, orNames, type Payable } from "@/lib/outing";

/** Offers a group can use, and whose card each needs. */
export const WhoPays = ({ rows, people, app }: { rows: Payable[]; people: number; app?: boolean }) => (
  <ul className="mt-2 space-y-2">
    {rows.map(({ offer, saving, payers }) => {
      const anyone = !offer.payments.length && payers.length === people;
      const notes = [
        saving && saving.short > 0 && `Add ${inr(saving.short)} to the bill to use it`,
        offer.checkFirst,
        isSure({ offer, saving }) && mayBeCapped(offer) && "The bank may cap this",
        offer.termsUnread && "Conditions couldn't be read, so check the terms",
      ].filter(Boolean);
      return (
        <li key={offer.id} className="rounded-lg border bg-card p-3">
          <p className="break-words font-bold">
            {anyone ? "Anyone can pay" : `${orNames(payers)} can pay`}
            {saving?.amount ? `: ${saving.atMost ? "up to " : ""}${inr(saving.amount)} ${isCashback(offer) ? "cashback" : "off"}` : ""}
          </p>
          <p className="break-words">
            {app && `${offer.merchant}: `}
            {offer.title}
          </p>
          {!anyone && <p className="text-muted-foreground">With {offer.payWith ?? offer.payments.join(" or ")}</p>}
          {offer.code && <p>Code {offer.code}</p>}
          {notes.length > 0 && <p className="font-semibold">{notes.join(". ")}</p>}
          <a href={offer.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center font-semibold underline underline-offset-4">
            {isSure({ offer, saving }) || offer.checkFirst ? "Check the terms" : "Read the terms"}
          </a>
        </li>
      );
    })}
  </ul>
);
