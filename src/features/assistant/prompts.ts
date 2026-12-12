import type { FlightResult } from "@/features/chat/types";
import type {
  FlightSearchIssue,
  ResolvedFlightSearch,
} from "@/features/flights/flight-search";

export const UNSUPPORTED_MESSAGE =
  "I can't book, buy, cancel, or change tickets — this demo assistant doesn't connect to reservation or payment systems. I can help with Air India policy information (for example baggage or check-in rules) or show sample flight results for a route and date. Try: \"Find flights from Delhi to Mumbai tomorrow.\"";

const CITY_EXAMPLES = "Delhi, Mumbai, Bengaluru, Hyderabad, or Goa";

function timeOfDay(iso: string): string {
  return iso.split("T")[1]?.slice(0, 5) ?? iso;
}

function dateOf(iso: string): string {
  return iso.split("T")[0] ?? iso;
}

function humanDuration(isoDuration: string): string {
  const hours = /(\d+)H/u.exec(isoDuration)?.[1];
  const minutes = /(\d+)M/u.exec(isoDuration)?.[1];
  const parts: string[] = [];
  if (hours) {
    parts.push(`${hours}h`);
  }
  if (minutes) {
    parts.push(`${minutes}m`);
  }
  return parts.join(" ") || isoDuration;
}

function describeFlight(flight: FlightResult): string {
  const status =
    flight.status && flight.status !== "scheduled" ? ` · ${flight.status}` : "";
  const price = flight.priceLabel ? ` · ${flight.priceLabel}` : "";
  return `${flight.flightNumber} · ${timeOfDay(flight.departureTime)} → ${timeOfDay(flight.arrivalTime)} · ${humanDuration(flight.duration)}${price}${status}`;
}

export function formatFlightResults(
  query: ResolvedFlightSearch,
  results: readonly FlightResult[],
): string {
  const header = `Sample flights from ${query.origin.city} (${query.origin.iataCode}) to ${query.destination.city} (${query.destination.iataCode}) on ${query.departureDate} — demo data, not live availability or pricing:`;
  const lines = results.map((flight) => `- ${describeFlight(flight)}`);
  return [header, ...lines].join("\n");
}

export function formatNoFlightResults(query: ResolvedFlightSearch): string {
  return `No sample flights are available for ${query.origin.city} (${query.origin.iataCode}) to ${query.destination.city} (${query.destination.iataCode}) on ${query.departureDate} in this demo dataset. I only show flights from the sample dataset, so I can't suggest alternatives on other dates — try a different date or a supported route such as Delhi to Mumbai.`;
}

export function formatFlightDetail(flight: FlightResult): string {
  const price = flight.priceLabel ? `\nSample fare: ${flight.priceLabel}` : "";
  const status =
    flight.status && flight.status !== "scheduled"
      ? `\nStatus: ${flight.status}`
      : "";
  return `${flight.flightNumber} — ${flight.origin} to ${flight.destination} on ${dateOf(flight.departureTime)}.\nDeparture: ${timeOfDay(flight.departureTime)} · Arrival: ${timeOfDay(flight.arrivalTime)} · Duration: ${humanDuration(flight.duration)}${price}${status}\nThis is sample/demo flight information, not a real booking option.`;
}

export function formatAmbiguousFollowUp(matches: readonly FlightResult[]): string {
  const options = matches.map((flight) => describeFlight(flight)).join("\n");
  return `More than one sample flight matches that. Which one do you mean?\n${options}`;
}

export function formatUnmatchedFollowUp(
  results: readonly FlightResult[],
): string {
  if (results.length === 0) {
    return "I don't have any sample flight results in this conversation yet, so I can't look that flight up from the message text alone. Tell me a route and date (for example: \"Find flights from Delhi to Mumbai tomorrow\") and I'll search the sample dataset.";
  }
  const options = results.map((flight) => describeFlight(flight)).join("\n");
  return `I couldn't match that to one of the sample flights shown above. Which flight do you mean?\n${options}`;
}

const FIELD_PROMPTS: Record<string, string> = {
  origin:
    `Which city are you flying from? I can search sample flights from supported cities such as ${CITY_EXAMPLES}.`,
  destination:
    `Which city are you flying to? I can search sample flights to supported cities such as ${CITY_EXAMPLES}.`,
  departureDate:
    "On which date? You can say \"tomorrow\", a weekday name, or a date like 2026-12-20.",
};

function fieldPrompt(issue: FlightSearchIssue): string {
  switch (issue.field) {
    case "origin":
      return issue.code === "unsupported_airport"
        ? `I don't have sample flights from that origin. ${FIELD_PROMPTS.origin}`
        : (FIELD_PROMPTS.origin as string);
    case "destination":
      return issue.code === "unsupported_airport"
        ? `I don't have sample flights to that destination. ${FIELD_PROMPTS.destination}`
        : (FIELD_PROMPTS.destination as string);
    case "departureDate":
      if (issue.code === "ambiguous_date") {
        return "That date is ambiguous — please give an exact date, such as \"tomorrow\", a weekday name, or YYYY-MM-DD.";
      }
      if (issue.code === "date_in_past") {
        return "That date is in the past. Which future date should I search?";
      }
      return FIELD_PROMPTS.departureDate as string;
    case "route":
      return "Origin and destination must be two different cities. Which route should I search?";
    default:
      return "Could you rephrase your flight search?";
  }
}

/**
 * Builds a clarification asking only for the missing/invalid parameters
 * (ORCHESTRATION-003), one prompt per affected field.
 */
export function buildClarificationMessage(issues: readonly FlightSearchIssue[]): string {
  const seen = new Set<string>();
  const prompts: string[] = [];

  for (const issue of issues) {
    const prompt = fieldPrompt(issue);
    if (!seen.has(prompt)) {
      seen.add(prompt);
      prompts.push(prompt);
    }
  }

  return `I can search sample flights — I just need a bit more information. ${prompts.join(" ")}`;
}
