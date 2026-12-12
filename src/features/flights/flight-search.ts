import { z } from "zod";

import {
  flightResultSchema,
  type FlightResult,
} from "@/features/chat/types";

import { resolveAirport, type Airport } from "./airports";
import {
  addDaysToYmd,
  isRealIsoDate,
  todayInDemoTimezone,
  weekdayOfYmd,
} from "./demo-dates";
import {
  MOCK_FLIGHT_TEMPLATES,
  materializeMockFlight,
  type MaterializedMockFlight,
} from "./mock-flights";

export const flightSearchInputSchema = z
  .object({
    origin: z.string().trim().min(1),
    destination: z.string().trim().min(1),
    departureDate: z.string().trim().min(1),
  })
  .strict();

export type FlightSearchInput = z.infer<typeof flightSearchInputSchema>;

export type ResolvedFlightSearch = {
  origin: Airport;
  destination: Airport;
  departureDate: string;
};

export type FlightSearchIssueCode =
  | "missing_field"
  | "invalid_field"
  | "unsupported_airport"
  | "same_origin_destination"
  | "invalid_date"
  | "ambiguous_date"
  | "date_in_past";

export type FlightSearchIssue = {
  field?: "origin" | "destination" | "departureDate" | "route";
  code: FlightSearchIssueCode;
  message: string;
};

export type FlightSearchParseResult =
  | { ok: true; query: ResolvedFlightSearch }
  | { ok: false; issues: FlightSearchIssue[] };

const WEEKDAYS: Readonly<Record<string, number>> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Resolves a relative date expression to an ISO date under the demo timezone
 * policy (TD-012): "today", "tomorrow", "day after tomorrow", or a bare
 * weekday name meaning the next such weekday strictly after today (1-7 days
 * ahead). Anything else — including ambiguous "next friday" / "this friday"
 * phrasing — returns undefined so callers ask for clarification instead of
 * silently substituting a date (FLIGHT-004).
 */
export function resolveRelativeDate(
  expression: string,
  now: Date,
): string | undefined {
  const normalized = expression.trim().replace(/\s+/gu, " ").toLowerCase();
  const today = todayInDemoTimezone(now);

  if (normalized === "today") {
    return today;
  }
  if (normalized === "tomorrow") {
    return addDaysToYmd(today, 1);
  }
  if (normalized === "day after tomorrow") {
    return addDaysToYmd(today, 2);
  }

  const weekday = WEEKDAYS[normalized];
  if (weekday !== undefined) {
    const delta = (weekday - weekdayOfYmd(today) + 7) % 7;
    return addDaysToYmd(today, delta === 0 ? 7 : delta);
  }

  return undefined;
}

function isAmbiguousWeekdayExpression(expression: string): boolean {
  const normalized = expression.trim().replace(/\s+/gu, " ").toLowerCase();
  return /^(next|this) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/u.test(
    normalized,
  );
}

type ResolvedDateResult =
  | { ok: true; date: string }
  | { ok: false; issue: FlightSearchIssue };

function resolveDepartureDate(
  rawDate: string,
  now: Date,
  today: string,
): ResolvedDateResult {
  if (/^\d{4}-\d{2}-\d{2}$/u.test(rawDate)) {
    if (!isRealIsoDate(rawDate)) {
      return {
        ok: false,
        issue: {
          field: "departureDate",
          code: "invalid_date",
          message: `"${rawDate}" is not a real calendar date. Use a valid YYYY-MM-DD date.`,
        },
      };
    }
    if (rawDate < today) {
      return {
        ok: false,
        issue: {
          field: "departureDate",
          code: "date_in_past",
          message: `"${rawDate}" is in the past. Choose today or a future date.`,
        },
      };
    }
    return { ok: true, date: rawDate };
  }

  const resolved = resolveRelativeDate(rawDate, now);
  if (resolved !== undefined) {
    return { ok: true, date: resolved };
  }

  if (isAmbiguousWeekdayExpression(rawDate)) {
    return {
      ok: false,
      issue: {
        field: "departureDate",
        code: "ambiguous_date",
        message: `"${rawDate}" is ambiguous. Please give an exact date (for example tomorrow, a weekday name, or YYYY-MM-DD).`,
      },
    };
  }

  return {
    ok: false,
    issue: {
      field: "departureDate",
      code: "invalid_date",
      message: `"${rawDate}" could not be understood as a date. Use YYYY-MM-DD, "tomorrow", or a weekday name.`,
    },
  };
}

/**
 * Validates and resolves raw search input (origin/destination as city names
 * or IATA codes, departure date as ISO or supported relative expression)
 * into a resolver query. All applicable issues are collected so callers can
 * ask only for the missing or invalid values (FLIGHT-003).
 */
export function parseFlightSearchInput(
  raw: unknown,
  now: Date = new Date(),
): FlightSearchParseResult {
  const parsed = flightSearchInputSchema.safeParse(raw);
  const issues: FlightSearchIssue[] = [];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      const isMissing =
        issue.code === "invalid_type" && issue.input === undefined;
      if (field === "origin" || field === "destination" || field === "departureDate") {
        issues.push({
          field,
          code: isMissing ? "missing_field" : "invalid_field",
          message: isMissing ? `${field} is required.` : `${field} is invalid.`,
        });
      } else {
        issues.push({
          code: "invalid_field",
          message: "Search input contains unsupported fields.",
        });
      }
    }
    return { ok: false, issues };
  }

  const { origin: rawOrigin, destination: rawDestination, departureDate } = parsed.data;

  const origin = resolveAirport(rawOrigin);
  if (!origin) {
    issues.push({
      field: "origin",
      code: "unsupported_airport",
      message: `Origin "${rawOrigin}" is not a supported airport. Supported cities are listed in the airport catalog.`,
    });
  }

  const destination = resolveAirport(rawDestination);
  if (!destination) {
    issues.push({
      field: "destination",
      code: "unsupported_airport",
      message: `Destination "${rawDestination}" is not a supported airport. Supported cities are listed in the airport catalog.`,
    });
  }

  if (origin && destination && origin.iataCode === destination.iataCode) {
    issues.push({
      field: "route",
      code: "same_origin_destination",
      message: `Origin and destination are both ${origin.city} (${origin.iataCode}). Choose two different airports.`,
    });
  }

  const resolvedDate = resolveDepartureDate(
    departureDate,
    now,
    todayInDemoTimezone(now),
  );
  if (!resolvedDate.ok) {
    issues.push(resolvedDate.issue);
  }

  if (!origin || !destination || !resolvedDate.ok || issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    query: {
      origin,
      destination,
      departureDate: resolvedDate.date,
    },
  };
}

function formatIsoDuration(durationMinutes: number): string {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  const parts: string[] = [];

  if (hours > 0) {
    parts.push(`${hours}H`);
  }
  if (minutes > 0 || parts.length === 0) {
    parts.push(`${minutes}M`);
  }

  return `PT${parts.join("")}`;
}

function formatPriceLabel(amountInr: number): string {
  return `INR ${amountInr.toLocaleString("en-IN")}`;
}

/**
 * Maps a materialized fixture to the shared chat FlightResult contract.
 * Every result is labeled mock data (FLIGHT-007) via isMockData, enforced
 * by parsing against flightResultSchema.
 */
export function toFlightResult(flight: MaterializedMockFlight): FlightResult {
  return flightResultSchema.parse({
    id: flight.id,
    flightNumber: flight.flightNumber,
    origin: flight.origin,
    destination: flight.destination,
    departureTime: flight.departureAt,
    arrivalTime: flight.arrivalAt,
    duration: formatIsoDuration(flight.durationMinutes),
    status: flight.status,
    priceLabel: formatPriceLabel(flight.priceAmountInr),
    isMockData: true,
  });
}

/**
 * Deterministic fixture search (FLIGHT-001, FLIGHT-005, FLIGHT-006):
 * returns typed matches for the exact resolved route and ISO date, sorted
 * by departure time. No fixture match returns an honest empty array; the
 * assistant/UI must present that as "no sample flights", never invent
 * alternatives on other dates or routes.
 */
export function searchFlights(
  query: ResolvedFlightSearch,
  now: Date = new Date(),
): FlightResult[] {
  const today = todayInDemoTimezone(now);

  return MOCK_FLIGHT_TEMPLATES.map((template) =>
    materializeMockFlight(template, today),
  )
    .filter(
      (flight) =>
        flight.origin === query.origin.iataCode &&
        flight.destination === query.destination.iataCode &&
        flight.departureDateYmd === query.departureDate,
    )
    .sort((a, b) => {
      const byTime = a.departureInstantMs - b.departureInstantMs;
      return byTime !== 0 ? byTime : a.flightNumber.localeCompare(b.flightNumber);
    })
    .map(toFlightResult);
}

export type FlightReference = {
  flightNumber?: string;
  departureTime?: string;
};

export type FlightFollowUpResolution =
  | { status: "resolved"; flight: FlightResult }
  | { status: "ambiguous"; matches: FlightResult[] }
  | { status: "none" };

function normalizeFlightNumber(value: string): string {
  return value.replace(/[\s-]/gu, "").toUpperCase();
}

function normalizeTimeOfDay(value: string): string | undefined {
  const match = /^(\d{1,2}):(\d{2})$/u.exec(value.trim());
  if (!match) {
    return undefined;
  }
  return `${match[1]?.padStart(2, "0")}:${match[2]}`;
}

function departureTimeOfDay(flight: FlightResult): string | undefined {
  const time = flight.departureTime.split("T")[1];
  return time ? time.slice(0, 5) : undefined;
}

/**
 * Resolves a follow-up reference against structured flight results from the
 * current conversation (FLIGHT-008/FLIGHT-009). The reference criteria are
 * expected to be extracted by the orchestrator; this function only ever
 * matches against the supplied structured results and never infers details
 * from free-form prose (FLIGHT-010). Exactly one match resolves; multiple
 * matches are ambiguous; zero matches (or no criteria) cannot resolve.
 */
export function resolveFlightFollowUp(
  results: readonly FlightResult[],
  reference: FlightReference,
): FlightFollowUpResolution {
  const wantedNumber = reference.flightNumber
    ? normalizeFlightNumber(reference.flightNumber)
    : undefined;
  const wantedTime = reference.departureTime
    ? normalizeTimeOfDay(reference.departureTime)
    : undefined;

  if (!wantedNumber && !wantedTime) {
    return { status: "none" };
  }

  const matches = results.filter((flight) => {
    if (wantedNumber && normalizeFlightNumber(flight.flightNumber) !== wantedNumber) {
      return false;
    }
    if (wantedTime && departureTimeOfDay(flight) !== wantedTime) {
      return false;
    }
    return true;
  });

  if (matches.length === 1) {
    return { status: "resolved", flight: matches[0] as FlightResult };
  }
  if (matches.length > 1) {
    return { status: "ambiguous", matches };
  }
  return { status: "none" };
}
