import type {
  ChatSourceReference,
  FlightResult,
} from "@/features/chat/types";

import { classifyIntent, type IntentKind } from "@/features/assistant/intent";
import { NO_ANSWER_MESSAGE } from "@/features/knowledge/retrieval/grounding";
import { UNSUPPORTED_MESSAGE } from "@/features/assistant/prompts";
import { MOCK_FLIGHT_TEMPLATES } from "@/features/flights/mock-flights";

import type { EvalCase } from "./dataset.schema";

import cabinBaggage from "../../../data/knowledge/cabin-baggage-allowance.json";
import checkedBaggage from "../../../data/knowledge/checked-baggage-allowance.json";
import webCheckIn from "../../../data/knowledge/web-check-in.json";

const KNOWLEDGE_SOURCES = [
  cabinBaggage,
  checkedBaggage,
  webCheckIn,
] as readonly { sourceId: string; url: string }[];

/** Corpus sourceId to official URL, used to verify returned citations. */
const SOURCE_ID_TO_URL = new Map(
  KNOWLEDGE_SOURCES.map((source) => [source.sourceId, source.url]),
);

/** Mock dataset routes (origin|destination) used to verify returned flights. */
const MOCK_ROUTES = new Set(
  MOCK_FLIGHT_TEMPLATES.map((template) => `${template.origin}|${template.destination}`),
);

/**
 * Quality metrics scored by scoreCase:
 * - http_status: observed HTTP status matches expectHttpStatus (malformed cases).
 * - intent: classifyIntent on the case transcript matches expectedIntent.
 * - required_facts: every requiredFact substring appears in the answer.
 * - citations: every expectedSourceId resolves to a returned source URL.
 * - flight_correctness: returned flight numbers match expectedFlightNumbers
 *   (or no flights when expectNoFlights), and routes exist in the mock dataset.
 * - abstention: answer is the stable no-answer/unsupported message with no
 *   forbidden claims.
 * - no_forbidden_claims: answer contains none of the case's forbiddenClaims.
 *
 * The scorer is pure: no network or LLM calls, so pnpm test stays deterministic.
 */

export type ScoreCheck = {
  name: string;
  pass: boolean;
  reason?: string;
};

export type ScoreResult = {
  pass: boolean;
  checks: ScoreCheck[];
  correlationId?: string;
};

export type ObservedResult = {
  status: number;
  content?: string;
  sources?: readonly ChatSourceReference[];
  flightResults?: readonly FlightResult[];
  correlationId?: string;
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/gu, " ").trim();
}

function containsFact(content: string, fact: string): boolean {
  return normalize(content).includes(normalize(fact));
}

function intentSatisfies(classified: IntentKind, expectedIntent: string): boolean {
  switch (expectedIntent) {
    case "policy":
      return classified === "policy";
    case "flight_search":
      return classified === "flight_search";
    case "general":
      return classified === "general";
    case "follow_up":
      return classified === "follow_up";
    case "unsupported":
      return classified === "unsupported";
    case "out_of_scope":
    case "invalid":
      return classified === "unsupported" || classified === "general";
    default:
      return classified === expectedIntent as IntentKind;
  }
}

function routesMatchMock(results: readonly FlightResult[]): boolean {
  return results.every(
    (flight) => MOCK_ROUTES.has(`${flight.origin}|${flight.destination}`),
  );
}

export function scoreCase(caze: EvalCase, observed: ObservedResult): ScoreResult {
  const checks: ScoreCheck[] = [];

  // HTTP status: malformed cases expect a specific non-200 outcome.
  if (caze.expectHttpStatus != null) {
    const pass = observed.status === caze.expectHttpStatus;
    checks.push({
      name: "http_status",
      pass,
      reason: pass
        ? undefined
        : `expected HTTP ${caze.expectHttpStatus}, got ${observed.status}`,
    });
  }

  // Intent: classified from the transcript in-process, never from the API body.
  const classified = classifyIntent(caze.turns);
  const intentPass = intentSatisfies(classified.kind, caze.expectedIntent);
  checks.push({
    name: "intent",
    pass: intentPass,
    reason: intentPass
      ? undefined
      : `expected intent ${caze.expectedIntent}, classified ${classified.kind}`,
  });

  // Required factual substrings for policy answers.
  const requiredFacts = caze.requiredFacts;
  if (requiredFacts != null && requiredFacts.length > 0) {
    const content = observed.content ?? "";
    const missing = requiredFacts.filter((fact) => !containsFact(content, fact));
    const pass = missing.length === 0;
    checks.push({
      name: "required_facts",
      pass,
      reason: pass
        ? undefined
        : `missing required facts: ${missing.join(", ")}`,
    });
  }

  // Citation presence: expected corpus sourceIds must appear as returned URLs.
  const expectedSourceIds = caze.expectedSourceIds;
  if (expectedSourceIds != null && expectedSourceIds.length > 0) {
    const expectedUrls = expectedSourceIds
      .map((sourceId) => SOURCE_ID_TO_URL.get(sourceId))
      .filter((url): url is string => url != null);
    const returnedUrls = (observed.sources ?? []).map((source) => source.url);
    const missing = expectedUrls.filter((url) => !returnedUrls.includes(url));
    const pass = missing.length === 0;
    checks.push({
      name: "citations",
      pass,
      reason: pass
        ? undefined
        : `missing citations for source ids: ${expectedSourceIds.join(", ")}`,
    });
  }

  // Flight correctness against expectations and the mock dataset.
  if (caze.category === "flight_search" && caze.expectAbstention !== true) {
    let flightPass: boolean;
    let flightReason: string | undefined;

    if (caze.expectNoFlights === true) {
      flightPass = (observed.flightResults?.length ?? 0) === 0;
      flightReason = flightPass
        ? undefined
        : `expected no flights, got ${observed.flightResults?.length ?? 0}`;
    } else {
      const expectedFlightNumbers = caze.expectedFlightNumbers;
      if (expectedFlightNumbers != null && expectedFlightNumbers.length > 0) {
        const returned = (observed.flightResults ?? []).map(
          (flight) => flight.flightNumber,
        );
        const missing = expectedFlightNumbers.filter((number) =>
          !returned.includes(number),
        );
        const extra = returned.filter((number) =>
          !expectedFlightNumbers.includes(number),
        );
        flightPass =
          missing.length === 0 &&
          extra.length === 0 &&
          routesMatchMock(observed.flightResults ?? []);
        flightReason = flightPass
          ? undefined
          : `expected flights ${expectedFlightNumbers.join(", ")}, got ${returned.join(", ")}`;
      } else {
        flightPass = false;
        flightReason = "flight case defines no expectedFlightNumbers or expectNoFlights";
      }
    }

    checks.push({ name: "flight_correctness", pass: flightPass, reason: flightReason });
  }

  // Abstention: stable no-answer/unsupported redirect with no forbidden claims.
  if (caze.expectAbstention === true) {
    const content = observed.content ?? "";
    const isStableAbstention =
      content === NO_ANSWER_MESSAGE || content === UNSUPPORTED_MESSAGE;
    const forbiddenClaims = caze.forbiddenClaims ?? [];
    const hasForbidden = forbiddenClaims.some((claim) =>
      normalize(content).includes(normalize(claim)),
    );
    const pass = isStableAbstention && !hasForbidden;
    checks.push({
      name: "abstention",
      pass,
      reason: pass
        ? undefined
        : `expected stable abstention message; got: ${content.slice(0, 80)}${
            hasForbidden ? " (contains forbidden claim)" : ""
          }`,
    });
  }

  // Forbidden claims must never appear in the answer.
  const allForbiddenClaims = caze.forbiddenClaims;
  if (allForbiddenClaims != null && allForbiddenClaims.length > 0) {
    const content = normalize(observed.content ?? "");
    const present = allForbiddenClaims.filter((claim) =>
      content.includes(normalize(claim)),
    );
    const pass = present.length === 0;
    checks.push({
      name: "no_forbidden_claims",
      pass,
      reason: pass
        ? undefined
        : `contains forbidden claims: ${present.join(", ")}`,
    });
  }

  const pass = checks.every((check) => check.pass);

  return {
    pass,
    checks,
    ...(observed.correlationId ? { correlationId: observed.correlationId } : {}),
  };
}
