import { Search, WalletCards } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { OfferTicket, TicketSkeleton } from "@/components/OfferTicket";
import { SourceNote } from "@/components/SourceNote";
import { useWallet } from "@/hooks/use-stored";
import { useCity } from "@/lib/places";
import { cardChoices, cardsOf } from "@/lib/cards";
import { canPay, CATEGORIES, daysLeft, inr, isCashback, PAYMENT_NAMES, rankFor, runsIn, useOffers } from "@/lib/offers";

const EVERYTHING = "Everything";
const MAX_BILL = 1_000_000;

const Offers = () => {
  const query = useOffers();
  const wallet = useWallet();
  const [params, setParams] = useSearchParams();
  const [mineOnly, setMineOnly] = useState(wallet.list.length > 0);
  const q = params.get("q") ?? "";
  // Food first, unless someone is searching for a name that may be anything.
  const category = params.get("in") ?? (q ? EVERYTHING : "Food & dining");
  const withCode = params.get("code") === "1";
  const typed = (params.get("bill") ?? "").replace(/\D/g, "");
  const billText = typed && String(Math.min(Number(typed), MAX_BILL));
  const bill = Number(billText) || undefined;

  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });

  const { city } = useCity();
  const all = useMemo(() => (query.data?.offers ?? []).filter((o) => runsIn(o, city.id)), [query.data, city.id]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = all.filter((o) => {
      if (category !== EVERYTHING && o.category !== category) return false;
      if (withCode && !o.code) return false;
      if (mineOnly && !canPay(o, wallet.list)) return false;
      const text = `${o.merchant} ${o.title} ${o.code ?? ""} ${o.payWith ?? ""} ${o.payments.join(" ")} ${o.category}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    if (bill) return rankFor(bill, list);
    return list
      .sort((a, b) => (daysLeft(a) ?? 9999) - (daysLeft(b) ?? 9999))
      .map((offer) => ({ offer, saving: undefined }));
  }, [all, q, category, withCode, mineOnly, wallet.list, bill]);

  const best = bill && shown[0]?.saving?.amount ? shown[0] : undefined;
  const bestText = () => {
    const { offer, saving } = best!;
    const what = `${inr(saving!.amount)} ${isCashback(offer) ? "cashback" : "off"} at ${offer.merchant}`;
    const using = offer.payWith ? ` with ${/^(HSBC|SBI|RBL|[AI])/.test(offer.payWith) ? "an" : "a"} ${offer.payWith}` : "";
    if (saving!.atMost) return `Up to ${what}${using}. The exact amount depends on the terms.`;
    const { percent, cap } = offer.discount;
    const unless = !offer.terms || (percent !== undefined && !cap) ? ", unless the terms limit it" : "";
    return `Best: ${what}${using}, so ${inr(bill! - saving!.amount)} in the end${unless}${offer.onlyOn ? `. Only on ${offer.onlyOn}` : ""}.`;
  };
  const toggleBank = (name: string) => {
    if (!wallet.list.length) setMineOnly(true);
    if (!wallet.list.includes(name)) return wallet.toggle(name);
    const cards = cardsOf(name, wallet.list);
    wallet.set(wallet.list.filter((w) => w !== name && !cards.includes(w)));
  };
  const usedPayments = PAYMENT_NAMES.filter((n) => wallet.list.includes(n) || all.some((o) => o.payments.includes(n)));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="display text-5xl sm:text-6xl">Offers</h1>
      <SourceNote query={query} className="mt-3" />

      <section aria-label="Work out your best offer" className="mt-6 grid gap-6 rounded-xl border bg-card p-4 sm:p-6 md:grid-cols-[16rem_1fr]">
        <div>
          <label htmlFor="bill" className="block text-lg font-bold">
            Your bill
          </label>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-2xl font-bold" aria-hidden>
              ₹
            </span>
            <input
              id="bill"
              inputMode="numeric"
              value={billText}
              onChange={(e) => set("bill", e.target.value.replace(/\D/g, "").slice(0, 7))}
              placeholder="800"
              className="field h-14 w-full text-2xl font-bold"
            />
          </div>
          <p className="mt-2 text-base text-muted-foreground" aria-live="polite">
            {best
              ? bestText()
              : bill
                ? "No offer here takes a set amount off this bill."
                : "Enter an amount to sort offers by what you'd save."}
          </p>
        </div>
        <fieldset className="min-w-0">
          <legend className="flex items-center gap-2 text-lg font-bold">
            <WalletCards className="h-5 w-5" aria-hidden /> How you pay
          </legend>
          <p className="text-base text-muted-foreground">Pick what you have. It stays on this device, and no card numbers are needed.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {usedPayments.map((name) => (
              <button
                key={name}
                type="button"
                className="chip"
                aria-pressed={wallet.list.includes(name)}
                onClick={() => toggleBank(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {usedPayments
            .filter((name) => wallet.list.includes(name))
            .map((name) => ({ name, cards: cardChoices(name, query.data?.offers ?? [], wallet.list) }))
            .filter(({ cards }) => cards.length)
            .map(({ name, cards }) => (
              <div key={name} role="group" aria-labelledby={`cards-${name}`} className="mt-4">
                <p id={`cards-${name}`} className="font-semibold">
                  Which from {name} do you have?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {cards.map((card) => (
                    <button key={card} type="button" className="chip" aria-pressed={wallet.list.includes(card)} onClick={() => wallet.toggle(card)}>
                      {card.slice(name.length + 1).replace(/^./, (c) => c.toUpperCase())}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          <label className="mt-3 flex min-h-10 w-fit cursor-pointer items-center gap-2">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="h-5 w-5 accent-[hsl(var(--primary))]" />
            Only show offers I can use
          </label>
        </fieldset>
      </section>

      <div className="mt-6 flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted-foreground" aria-hidden />
          <input type="search" value={q} onChange={(e) => set("q", e.target.value)} aria-label="Search offers" placeholder="Search a brand, bank or code" className="field w-full pl-10" />
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[...CATEGORIES.filter((c) => all.some((o) => o.category === c)), EVERYTHING].map((c) => (
            <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => set("in", c)}>
              {c}
            </button>
          ))}
        </div>
        <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2">
          <input type="checkbox" checked={withCode} onChange={(e) => set("code", e.target.checked ? "1" : "")} className="h-5 w-5 accent-[hsl(var(--primary))]" />
          Only show offers with a coupon code
        </label>
      </div>

      {query.data && (
        <p className="mt-6 text-muted-foreground" role="status">
          {shown.length} {shown.length === 1 ? "offer" : "offers"}, {bill ? "biggest saving first" : "ending soonest first"}
        </p>
      )}
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {query.isPending && Array.from({ length: 6 }, (_, i) => <TicketSkeleton key={i} />)}
        {shown.map(({ offer, saving }) => (
          <OfferTicket key={offer.id} offer={offer} saving={saving} bill={bill} />
        ))}
      </div>
      {query.data && !shown.length && (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="text-xl font-bold">{all.length ? "Nothing matches those choices" : "No offers could be read right now"}</p>
          {all.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMineOnly(false);
                setParams({ in: EVERYTHING }, { replace: true });
              }}
              className="mt-2 min-h-10 font-semibold underline underline-offset-4"
            >
              Show every offer
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default Offers;
