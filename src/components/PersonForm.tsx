import { useState, type FormEvent } from "react";
import { CardPicker } from "@/components/CardPicker";
import type { Offer } from "@/lib/offers";

interface Props {
  you: boolean;
  name?: string;
  cards?: string[];
  offers: Offer[];
  onSave: (name: string, cards: string[]) => void;
  onCancel?: () => void;
}

export const PersonForm = ({ you, name: startName = "", cards: startCards = [], offers, onSave, onCancel }: Props) => {
  const [name, setName] = useState(startName);
  const [cards, setCards] = useState(startCards);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave(name.trim(), cards);
  };
  return (
    <form onSubmit={save} className="mt-4 rounded-xl border bg-card p-4 sm:p-5">
      <label className="grid gap-1 font-medium">
        {you ? "Your name" : "Their name"}
        <input className="field w-full max-w-xs" value={name} maxLength={40} required autoComplete={you ? "given-name" : "off"} onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="mt-4 min-w-0">
        <legend className="font-medium">{you ? "How you can pay" : "How they can pay"}</legend>
        <p className="text-muted-foreground">Only bank and card names, never card numbers.</p>
        <CardPicker owned={cards} onChange={setCards} offers={offers} who={you ? "do you" : "do they"} />
      </fieldset>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="submit" className="min-h-11 rounded-lg bg-primary px-5 font-semibold text-primary-foreground">
          Save
        </button>
        {onCancel && (
          <button type="button" className="min-h-10 font-semibold underline underline-offset-4" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
