export interface CalendarEvent {
  /** Stays the same for the same thing, so a calendar can recognise it. */
  uid: string;
  title: string;
  details: string;
  location?: string;
  /** YYYY-MM-DD in India. */
  day: string;
  /** HH:MM in India. Without one, it lasts all day. */
  time?: string;
  /** When it was last changed, as an ISO time. */
  changed: string;
  /** Minutes before the start to remind someone. */
  remind?: number;
}

const HOURS = 2;
const compact = (iso: string) => iso.replace(/[-:]|\.\d+/g, "");

/** Start and end as calendars write them: whole days, or two hours in UTC. India has no clock changes. */
export function span({ day, time }: Pick<CalendarEvent, "day" | "time">): [string, string] {
  const start = Date.parse(time ? `${day}T${time}:00+05:30` : day);
  const at = (ms: number) => compact(new Date(ms).toISOString()).slice(0, time ? undefined : 8);
  return [at(start), at(start + (time ? HOURS : 24) * 3600_000)];
}

const escape = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Lines may be at most 75 bytes, and a character mustn't be cut in half. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = "";
  let used = 0;
  for (const c of line) {
    const n = bytes.encode(c).length;
    if (used + n > 75) {
      out += "\r\n ";
      used = 1;
    }
    out += c;
    used += n;
  }
  return out;
}

/** A calendar file that Apple, Google and Outlook calendars can open. */
export function toIcs(events: CalendarEvent[], name?: string): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mapily//Mapily//EN", "CALSCALE:GREGORIAN"];
  if (name) lines.push(`X-WR-CALNAME:${escape(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H");
  for (const e of events) {
    const [start, end] = span(e);
    const kind = e.time ? "" : ";VALUE=DATE";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escape(e.uid)}`,
      `DTSTAMP:${compact(new Date(e.changed).toISOString())}`,
      `DTSTART${kind}:${start}`,
      `DTEND${kind}:${end}`,
      `SUMMARY:${escape(e.title)}`,
      `DESCRIPTION:${escape(e.details)}`,
    );
    if (e.location) lines.push(`LOCATION:${escape(e.location)}`);
    if (!e.time) lines.push("TRANSP:TRANSPARENT"); // A reminder shouldn't block out the whole day.
    if (e.remind !== undefined)
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(e.title)}`, `TRIGGER:-PT${e.remind}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
