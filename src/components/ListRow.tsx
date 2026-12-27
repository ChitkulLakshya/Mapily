import { MapPin, Trash2 } from "lucide-react";
import { useState } from "react";
import { AddToCalendar } from "@/components/AddToCalendar";
import { PlaceRow } from "@/components/PlaceRow";
import { useList } from "@/hooks/use-list";
import { todayInIndia, type Offer } from "@/lib/offers";
import { visitEvent } from "@/lib/calendar";
import { NOTE_LIMIT, showWhen, type Entry } from "@/lib/list";
import { mapsUrl, type Place } from "@/lib/places";

interface Props {
  id: string;
  entry: Entry;
  /** Our own listing, when the place is on our map. */
  place?: Place;
  /** We looked, and it isn't on our map. */
  unlisted?: boolean;
  offersFor?: string;
  /** Offers there they can pay for, to put in the calendar. */
  offers?: Offer[];
}

const link = "min-h-10 font-semibold underline underline-offset-4";

/** Whether they've been, when, and what they want to remember. */
const Plan = ({ id, entry, name, place, offers }: { id: string; entry: Entry; name: string; place?: Place; offers?: Offer[] }) => {
  const { edit } = useList();
  const [open, setOpen] = useState(false);
  const been = entry.status === "been";
  const passed = !been && !!entry.date && entry.date < todayInIndia();
  const setBeen = (yes: boolean) => edit(id, { status: yes ? "been" : "want" });
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Your plan for ${name}`}>
        <button type="button" className="chip" aria-pressed={!been} onClick={() => setBeen(false)}>
          Want to go
        </button>
        <button type="button" className="chip" aria-pressed={been} onClick={() => setBeen(true)}>
          Been
        </button>
        <button type="button" className={`${link} ml-1`} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Done" : entry.date || entry.note ? "Edit date and note" : "Add a date or note"}
        </button>
      </div>
      {open ? (
        <div className="mt-3 grid gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="grid w-fit gap-1 font-medium">
              {been ? "When you went" : "When you're going"}
              <input
                type="date"
                className="field"
                value={entry.date ?? ""}
                onChange={(e) => edit(id, { date: e.target.value || undefined, ...(!e.target.value && { time: undefined }) })}
              />
            </label>
            {entry.date && (
              <label className="grid w-fit gap-1 font-medium">
                Time, if you know it
                <input type="time" className="field" value={entry.time ?? ""} onChange={(e) => edit(id, { time: e.target.value || undefined })} />
              </label>
            )}
          </div>
          <label className="grid gap-1 font-medium">
            Note
            <textarea
              className="field h-24 w-full py-2 font-normal"
              maxLength={NOTE_LIMIT}
              placeholder="What to order, who told you about it"
              value={entry.note ?? ""}
              onChange={(e) => edit(id, { note: e.target.value || undefined })}
            />
          </label>
        </div>
      ) : (
        <>
          {entry.date && (
            <p className="mt-2 font-semibold">
              {been ? "Went" : passed ? "Planned for" : "Going"} {showWhen(entry)}
              {passed && (
                <>
                  . Did you go?{" "}
                  <button type="button" className={link} onClick={() => setBeen(true)}>
                    Yes, I've been
                  </button>
                </>
              )}
            </p>
          )}
          {entry.date && !been && !passed && <AddToCalendar event={visitEvent(id, entry, place, offers)} />}
          {entry.note && <p className="mt-1 whitespace-pre-line break-words">{entry.note}</p>}
        </>
      )}
    </div>
  );
};

export const ListRow = ({ id, entry, place, unlisted, offersFor, offers }: Props) => {
  const { remove } = useList();
  if (place)
    return (
      <PlaceRow place={place} city={entry.city!} offersFor={offersFor}>
        <Plan id={id} entry={entry} name={place.name} place={place} offers={offers} />
      </PlaceRow>
    );
  const name = entry.name || "A place you saved";
  const href = entry.url ?? (entry.lat !== undefined && entry.lng !== undefined ? mapsUrl({ ...entry, lat: entry.lat, lng: entry.lng }) : undefined);
  return (
    <li className="border-b py-4 pl-3 pr-1">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-xl font-bold leading-tight">{name}</h3>
          {unlisted && <p className="mt-0.5 text-base text-muted-foreground">Not on our map</p>}
        </div>
        <button type="button" onClick={() => remove(id)} aria-label={`Remove ${name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-accent">
          <Trash2 className="h-5 w-5" />
        </button>
      </div>
      {href && (
        <a className="mt-1 inline-flex min-h-10 items-center gap-1.5 font-medium underline-offset-4 hover:underline" href={href} target="_blank" rel="noopener noreferrer">
          <MapPin className="h-4 w-4" aria-hidden /> Open in Google Maps
        </a>
      )}
      <Plan id={id} entry={entry} name={name} />
    </li>
  );
};
