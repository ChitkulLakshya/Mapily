import { calendarResponse } from "../server/offers/calendar.js";

export const GET = (request: Request) => calendarResponse(request.url);
