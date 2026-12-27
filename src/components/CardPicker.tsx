import { useId } from "react";
import { cardChoices, cardsOf, PAYMENT_NAMES, type Offer } from "@/lib/offers";

interface Props {
  /** Banks, apps and cards picked, as kept in the wallet. */
  owned: string[];
  onChange: (owned: string[]) => void;
  /** Offers that decide which banks and cards are worth asking about. */
  offers: Offer[];
  /** All offers, when the ones above are only for one city. */
  cardOffers?: Offer[];
  /** "Which from Axis Bank do you have?" */
  who?: string;
}

export const CardPicker = ({ owned, onChange, offers, cardOffers = offers, who = "do you" }: Props) => {
  const id = useId();
  const toggle = (item: string) => onChange(owned.includes(item) ? owned.filter((x) => x !== item) : [...owned, item]);
  const toggleBank = (name: string) => {
    if (!owned.includes(name)) return toggle(name);
    const cards = cardsOf(name, owned);
    onChange(owned.filter((w) => w !== name && !cards.includes(w)));
  };
  const names = PAYMENT_NAMES.filter((n) => owned.includes(n) || offers.some((o) => o.payments.includes(n)));
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {names.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={owned.includes(name)} onClick={() => toggleBank(name)}>
            {name}
          </button>
        ))}
      </div>
      {names
        .filter((name) => owned.includes(name))
        .map((name) => ({ name, cards: cardChoices(name, cardOffers, owned) }))
        .filter(({ cards }) => cards.length)
        .map(({ name, cards }) => (
          <div key={name} role="group" aria-labelledby={`${id}-${name}`} className="mt-4">
            <p id={`${id}-${name}`} className="font-semibold">
              Which from {name} {who} have?
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {cards.map((card) => (
                <button key={card} type="button" className="chip" aria-pressed={owned.includes(card)} onClick={() => toggle(card)}>
                  {card.slice(name.length + 1).replace(/^./, (c) => c.toUpperCase())}
                </button>
              ))}
            </div>
          </div>
        ))}
    </>
  );
};
