import type {
  ChatRequestMessage,
  FlightResult,
} from "@/features/chat/types";
import { isPolicyQuestionText } from "@/features/knowledge/retrieval/policy-intent";
import { AIRPORT_CATALOG, resolveAirport, type Airport } from "@/features/flights/airports";
import type { FlightReference } from "@/features/flights/flight-search";

export type IntentKind =
  | "policy"
  | "flight_search"
  | "follow_up"
  | "general"
  | "unsupported";

export type IntentDecision =
  | { kind: "follow_up"; reference: FlightReference }
  | {
      kind: "flight_search";
      rawInput: { origin?: string; destination?: string; departureDate?: string };
    }
  | { kind: "policy" }
  | { kind: "unsupported" }
  | { kind: "general" };

const WEEKDAY_NAMES =
  "sunday|monday|tuesday|wednesday|thursday|friday|saturday";

const ROUTE_SPAN_END =
  "(?=\\s+(?:on|tomorrow|today|day\\s+after|next|this|" +
  WEEKDAY_NAMES +
  "|\\d{4}-)|[.,;]|$)";

const FROM_TO_PATTERN = new RegExp(
  `\\bfrom\\s+([^.,;]+?)\\s+to\\s+([^.,;]+?)${ROUTE_SPAN_END}`,
  "iu",
);
const TO_FROM_PATTERN = new RegExp(
  `\\bto\\s+([^.,;]+?)\\s+from\\s+([^.,;]+?)${ROUTE_SPAN_END}`,
  "iu",
);

const FLIGHT_CUE_PATTERNS: readonly RegExp[] = [
  /\b(find|search|show|look\s+for|get)\b[^.;]{0,60}\bflights?\b/iu,
  /\bflights?\s+(from|to)\b/iu,
  new RegExp(
    `\\bfrom\\s+[^.;]{0,40}\\bto\\s+[^.;]{0,40}\\bflights?\\b`,
    "iu",
  ),
];

const BOOKING_ACTION_PATTERNS: readonly RegExp[] = [
  /\b(book|buy|purchase|reserve)\b[^.;]{0,40}\b(flight|ticket|seat|fare)\b/iu,
  /\bpay\b[^.;]{0,40}\b(ticket|fare|flight|booking)\b/iu,
  /\b(cancel|change|rebook|reschedule|refund)\s+(my|the)\s+(ticket|booking|reservation|flight)\b/iu,
];

type AirportMention = { airport: Airport; index: number; length: number };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function findAirportMentions(text: string): AirportMention[] {
  const lower = text.toLowerCase();
  const mentions: AirportMention[] = [];

  for (const match of lower.matchAll(/\b[a-z]{3}\b/gu)) {
    const airport = resolveAirport(match[0] ?? "");
    if (airport && match.index !== undefined) {
      mentions.push({ airport, index: match.index, length: match[0].length });
    }
  }

  for (const entry of AIRPORT_CATALOG) {
    const phrases = [entry.city, ...entry.aliases]
      .map((phrase) => phrase.toLowerCase())
      .sort((a, b) => b.length - a.length);

    for (const phrase of phrases) {
      const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "u");
      const match = pattern.exec(lower);
      if (match && match.index !== undefined) {
        mentions.push({ airport: entry, index: match.index, length: match[0].length });
      }
    }
  }

  mentions.sort((a, b) => a.index - b.index || b.length - a.length);

  return mentions.filter(
    (mention, index, all) =>
      index === 0 ||
      mention.index >= (all[index - 1]?.index ?? 0) + (all[index - 1]?.length ?? 0),
  );
}

function extractDateExpression(text: string): string | undefined {
  const iso = /\b\d{4}-\d{2}-\d{2}\b/u.exec(text);
  if (iso) {
    return iso[0];
  }

  const lower = text.toLowerCase();

  if (/\bday\s+after\s+tomorrow\b/u.test(lower)) {
    return "day after tomorrow";
  }

  const nextWeekday = new RegExp(`\\b(next|this)\\s+(${WEEKDAY_NAMES})\\b`, "u").exec(lower);
  if (nextWeekday) {
    return nextWeekday[0];
  }

  if (/\btomorrow\b/u.test(lower)) {
    return "tomorrow";
  }
  if (/\btoday\b/u.test(lower)) {
    return "today";
  }

  const bareWeekday = new RegExp(`\\b(${WEEKDAY_NAMES})\\b`, "u").exec(lower);
  return bareWeekday?.[0];
}

function extractFlightRawInput(
  text: string,
): IntentDecision & { kind: "flight_search" } {
  const rawInput: { origin?: string; destination?: string; departureDate?: string } = {};

  const fromTo = FROM_TO_PATTERN.exec(text);
  const toFrom = TO_FROM_PATTERN.exec(text);

  if (fromTo) {
    rawInput.origin = fromTo[1]?.trim();
    rawInput.destination = fromTo[2]?.trim();
  } else if (toFrom) {
    rawInput.destination = toFrom[1]?.trim();
    rawInput.origin = toFrom[2]?.trim();
  } else {
    const mentions = findAirportMentions(text);
    const [first, second] = mentions;

    if (first && second) {
      rawInput.origin = first.airport.iataCode;
      rawInput.destination = second.airport.iataCode;
    } else if (first) {
      const before = text.slice(Math.max(0, first.index - 24), first.index);
      if (/\bto\s*$/iu.test(before)) {
        rawInput.destination = first.airport.iataCode;
      } else {
        rawInput.origin = first.airport.iataCode;
      }
    }
  }

  const date = extractDateExpression(text);
  if (date) {
    rawInput.departureDate = date;
  }

  return { kind: "flight_search", rawInput };
}

function hasFlightCues(text: string): boolean {
  if (FLIGHT_CUE_PATTERNS.some((pattern) => pattern.test(text))) {
    return true;
  }
  return /\bflights?\b/iu.test(text) && findAirportMentions(text).length >= 2;
}

function extractReference(text: string): FlightReference {
  const reference: FlightReference = {};

  const flightNumber = /\bAI\s?\d{2,4}\b/iu.exec(text);
  if (flightNumber) {
    reference.flightNumber = flightNumber[0];
  }

  const time = /\b\d{1,2}:\d{2}\b/u.exec(text);
  if (time) {
    reference.departureTime = time[0];
  }

  return reference;
}

/**
 * Latest structured flight results preserved in conversation metadata
 * (assistant turns only; user-attached metadata is never trusted as state).
 */
export function latestFlightResults(
  messages: readonly ChatRequestMessage[],
): FlightResult[] {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "assistant") {
      continue;
    }
    const results = message.metadata?.flightResults;
    if (results && results.length > 0) {
      return results;
    }
  }
  return [];
}

function hasStrongFollowUpCue(text: string): boolean {
  if (/\bAI\s?\d{2,4}\b/iu.test(text)) {
    return true;
  }
  if (/\bthat flight\b/iu.test(text)) {
    return true;
  }
  return /\b\d{1,2}:\d{2}\b/u.test(text) && /\bflight\b/iu.test(text);
}

/**
 * Deterministic intent classification (TD-011 hybrid: explicit routing with
 * LLM generation only after routing; no provider tool-calling). Order:
 * strong follow-up references, referential follow-ups when structured
 * results exist, booking/transaction actions (unsupported), flight search
 * cues, policy topics (history-aware), then general assistance.
 */
export function classifyIntent(
  messages: readonly ChatRequestMessage[],
): IntentDecision {
  const current = [...messages].reverse().find((message) => message.role === "user");
  const text = current?.content ?? "";

  if (hasStrongFollowUpCue(text)) {
    return { kind: "follow_up", reference: extractReference(text) };
  }

  const priorResults = latestFlightResults(messages);
  if (
    priorResults.length > 0 &&
    /^(and|what about|how about)\b/iu.test(text.trim())
  ) {
    return { kind: "follow_up", reference: extractReference(text) };
  }

  if (BOOKING_ACTION_PATTERNS.some((pattern) => pattern.test(text))) {
    return { kind: "unsupported" };
  }

  if (hasFlightCues(text)) {
    return extractFlightRawInput(text);
  }

  const userTexts = messages
    .filter((message) => message.role === "user")
    .map((message) => message.content);
  if (userTexts.some((content) => isPolicyQuestionText(content))) {
    return { kind: "policy" };
  }

  return { kind: "general" };
}
