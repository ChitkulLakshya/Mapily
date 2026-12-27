import { CalendarPlus } from "lucide-react";
import type { CalendarEvent } from "../../shared/ics";
import { downloadEvents, googleLink } from "@/lib/calendar";

const link = "inline-flex min-h-10 items-center gap-1.5 font-semibold underline underline-offset-4";

/** Puts one event in someone's calendar. Google's opens filled in; others open the file. */
export const AddToCalendar = ({ event, label = "Add to Google Calendar" }: { event: CalendarEvent; label?: string }) => (
  <div className="flex flex-wrap items-center gap-x-5">
    <a className={link} href={googleLink(event)} target="_blank" rel="noopener noreferrer">
      <CalendarPlus className="h-4 w-4" aria-hidden /> {label}
    </a>
    <button type="button" className={link} onClick={() => downloadEvents([event], "mapily-event")} aria-label={`${event.title}: file for Apple Calendar or Outlook`}>
      Apple or Outlook
    </button>
  </div>
);
