import { Globe, Heart, Navigation, Phone, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { useSavedPlaces } from "@/hooks/use-stored";
import { directionsUrl, formatKm, kindLabel, type Place } from "@/lib/places";
import { cn } from "@/lib/utils";

interface Props {
  place: Place;
  city: string;
  km?: number;
  /** Brand name to look offers up by, when this place has any. */
  offersFor?: string;
  active?: boolean;
  onFocus?: () => void;
}

const action = "inline-flex min-h-10 items-center gap-1.5 text-base font-medium underline-offset-4 hover:underline";

export const PlaceRow = ({ place, city, km, offersFor, active, onFocus }: Props) => {
  const [saved, setSaved] = useSavedPlaces();
  const isSaved = place.id in saved;
  const toggle = () => {
    const next = { ...saved };
    if (isSaved) delete next[place.id];
    else next[place.id] = city;
    setSaved(next);
  };
  return (
    <li
      id={`place-${place.id}`}
      onMouseEnter={onFocus}
      onFocus={onFocus}
      className={cn("scroll-mt-40 border-b py-4 pl-3 pr-1 transition-colors", active && "bg-turmeric/20")}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-xl font-bold leading-tight">{place.name}</h3>
          <p className="mt-0.5 text-base text-muted-foreground">
            {[kindLabel(place.kind), place.area, km !== undefined && `${formatKm(km)} away`].filter(Boolean).join(" · ")}
          </p>
          {place.address && <p className="mt-1 line-clamp-2 break-words text-base">{place.address}</p>}
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${place.name} from saved` : `Save ${place.name}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-accent"
        >
          <Heart className={cn("h-5 w-5", isSaved && "fill-chilli text-chilli")} />
        </button>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-5">
        <a className={action} href={directionsUrl(place)} target="_blank" rel="noopener noreferrer">
          <Navigation className="h-4 w-4" aria-hidden /> Directions
        </a>
        {place.phone && (
          <a className={action} href={`tel:${place.phone}`}>
            <Phone className="h-4 w-4" aria-hidden /> Call
          </a>
        )}
        {place.website && (
          <a className={action} href={place.website} target="_blank" rel="noopener noreferrer">
            <Globe className="h-4 w-4" aria-hidden /> Website
          </a>
        )}
        {offersFor && (
          <Link className={cn(action, "font-bold")} to={`/offers?q=${encodeURIComponent(offersFor)}`}>
            <Ticket className="h-4 w-4" aria-hidden /> Offers
          </Link>
        )}
      </div>
    </li>
  );
};
