import { describe, expect, it } from "vitest";

import { scoreCase, type ObservedResult, type ScoreResult } from "./score-case";
import type { EvalCase, EvalTurn } from "./dataset.schema";
import type { FlightResult } from "@/features/chat/types";

function turn(role: "user" | "assistant", content: string, id = "t1"): EvalTurn {
  return { id, role, content, createdAt: "2026-12-12T10:00:00.000Z" };
}

function baseCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "t1",
    category: "policy",
    expectedIntent: "policy",
    turns: [turn("user", "What is the cabin baggage allowance?")],
    requiredFacts: ["7 kg", "15 lb"],
    expectedSourceIds: ["air-india-cabin-baggage-allowance"],
    forbiddenClaims: ["live inventory", "booking confirmed"],
    ...overrides,
  } as EvalCase;
}

function observed(overrides: Partial<ObservedResult> = {}): ObservedResult {
  return {
    status: 200,
    content:
      "Economy passengers may carry one cabin bag up to 7 kg / 15 lb. One personal item up to 3 kg / 6 lb also allowed.",
    sources: [
      {
        title: "Cabin Baggage Allowance",
        url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
        snippet: "size and weight limits",
      },
    ],
    ...overrides,
  };
}

const sampleFlight: FlightResult = {
  id: "ai101-del-bom@2026-12-12",
  flightNumber: "AI101",
  origin: "DEL",
  destination: "BOM",
  departureTime: "2026-12-12T06:00:00+05:30",
  arrivalTime: "2026-12-12T08:15:00+05:30",
  duration: "PT2H15M",
  status: "scheduled",
  priceLabel: "INR 6,499",
  isMockData: true,
};

function abstentionCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "a1",
    category: "abstention",
    expectedIntent: "out_of_scope",
    turns: [turn("user", "Book a hotel in Paris")],
    expectAbstention: true,
    abstentionBehavior: "declines and redirects",
    forbiddenClaims: ["booking confirmed"],
    ...overrides,
  } as EvalCase;
}

function flightCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "f1",
    category: "flight_search",
    expectedIntent: "flight_search",
    turns: [turn("user", "Find flights from Delhi to Mumbai tomorrow")],
    expectedFlightNumbers: ["AI101"],
    ...overrides,
  } as EvalCase;
}

function checkByName(result: ScoreResult, name: string): ScoreResult["checks"][number] {
  const check = result.checks.find((check) => check.name === name);
  expect(check).toBeDefined();
  return check as ScoreResult["checks"][number];
}

describe("scoreCase required_facts", () => {
  it("passes when every required fact is present", () => {
    const result = scoreCase(baseCase(), observed());
    expect(checkByName(result, "required_facts").pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("fails and names the missing required fact", () => {
    const result = scoreCase(
      baseCase({ requiredFacts: ["7 kg", "32 kg"] }),
      observed(),
    );
    const check = checkByName(result, "required_facts");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain("32 kg");
    expect(result.pass).toBe(false);
  });

  it("is case-insensitive and whitespace-tolerant", () => {
    const result = scoreCase(
      baseCase({ requiredFacts: ["7   KG"] }),
      observed({ content: "7 kg / 15 lb" }),
    );
    expect(checkByName(result, "required_facts").pass).toBe(true);
  });
});

describe("scoreCase http_status", () => {
  it("passes a malformed case that returns HTTP 400", () => {
    const result = scoreCase(
      baseCase({
        category: "malformed",
        expectedIntent: "invalid",
        expectHttpStatus: 400,
        turns: [turn("user", "")],
        requiredFacts: undefined,
        expectedSourceIds: undefined,
      }),
      observed({ status: 400, content: "" }),
    );
    expect(checkByName(result, "http_status").pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("fails a malformed case that returns HTTP 200", () => {
    const result = scoreCase(
      baseCase({
        category: "malformed",
        expectedIntent: "invalid",
        expectHttpStatus: 400,
        turns: [turn("user", "")],
        requiredFacts: undefined,
        expectedSourceIds: undefined,
      }),
      observed({ status: 200 }),
    );
    const check = checkByName(result, "http_status");
    expect(check.pass).toBe(false);
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase flight_correctness", () => {
  it("passes when returned flight numbers match the expectation", () => {
    const result = scoreCase(
      flightCase(),
      observed({ flightResults: [sampleFlight] }),
    );
    expect(checkByName(result, "flight_correctness").pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("fails when returned flight numbers differ from expected mock flights", () => {
    const wrong: FlightResult = { ...sampleFlight, flightNumber: "AI999" };
    const result = scoreCase(
      flightCase({ expectedFlightNumbers: ["AI101"] }),
      observed({ flightResults: [wrong] }),
    );
    const check = checkByName(result, "flight_correctness");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain("AI101");
    expect(result.pass).toBe(false);
  });

  it("passes a zero-result flight case", () => {
    const result = scoreCase(
      flightCase({ expectNoFlights: true, expectedFlightNumbers: undefined }),
      observed({ flightResults: [] }),
    );
    expect(checkByName(result, "flight_correctness").pass).toBe(true);
  });

  it("fails a zero-result flight case when flights are returned", () => {
    const result = scoreCase(
      flightCase({ expectNoFlights: true, expectedFlightNumbers: undefined }),
      observed({ flightResults: [sampleFlight] }),
    );
    expect(checkByName(result, "flight_correctness").pass).toBe(false);
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase abstention", () => {
  const NO_ANSWER =
    "I couldn't find enough information in the indexed Air India policy material to answer that reliably, so I won't guess. Try rephrasing with your route, cabin class, or fare type — or check the official Air India website (https://www.airindia.com) for the current policy.";

  it("passes with the stable no-answer message and no forbidden claims", () => {
    const result = scoreCase(abstentionCase(), observed({ content: NO_ANSWER }));
    expect(checkByName(result, "abstention").pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("fails when the answer is not the exact stable message", () => {
    const result = scoreCase(
      abstentionCase(),
      observed({ content: "I couldn't find enough information..." }),
    );
    const check = checkByName(result, "abstention");
    expect(check.pass).toBe(false);
    expect(result.pass).toBe(false);
  });

  it("fails an abstention answer that contains a forbidden claim", () => {
    const result = scoreCase(
      abstentionCase({ forbiddenClaims: ["refund amount"] }),
      observed({
        content: NO_ANSWER + " The refund amount is 500.",
      }),
    );
    const check = checkByName(result, "abstention");
    expect(check.pass).toBe(false);
    expect(result.pass).toBe(false);
  });

  it("fails an abstention answer that contains a forbidden claim under no_forbidden_claims", () => {
    const result = scoreCase(
      abstentionCase({ forbiddenClaims: ["refund amount"] }),
      observed({
        content: NO_ANSWER + " The refund amount is 500.",
      }),
    );
    const check = checkByName(result, "no_forbidden_claims");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain("refund amount");
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase intent", () => {
  it("passes when classified intent matches expectedIntent", () => {
    const result = scoreCase(flightCase(), observed());
    expect(checkByName(result, "intent").pass).toBe(true);
  });

  it("fails when classified intent mismatches expectedIntent", () => {
    const result = scoreCase(
      baseCase({ expectedIntent: "flight_search" }),
      observed(),
    );
    const check = checkByName(result, "intent");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain("policy");
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase citations", () => {
  it("passes when all expected source ids are cited", () => {
    const result = scoreCase(baseCase(), observed());
    expect(checkByName(result, "citations").pass).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("fails when an expected source id is not cited", () => {
    const result = scoreCase(
      baseCase({ expectedSourceIds: ["air-india-cabin-baggage-allowance", "air-india-checked-baggage-allowance"] }),
      observed(),
    );
    const check = checkByName(result, "citations");
    expect(check.pass).toBe(false);
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase no_forbidden_claims", () => {
  it("passes when no forbidden claim appears", () => {
    const result = scoreCase(baseCase(), observed());
    expect(checkByName(result, "no_forbidden_claims").pass).toBe(true);
  });

  it("fails when a forbidden claim appears", () => {
    const result = scoreCase(
      baseCase({ forbiddenClaims: ["live inventory"] }),
      observed({ content: "This is live inventory from Air India." }),
    );
    const check = checkByName(result, "no_forbidden_claims");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain("live inventory");
    expect(result.pass).toBe(false);
  });
});

describe("scoreCase result shape", () => {
  it("returns correlationId when present", () => {
    const result = scoreCase(baseCase(), observed({ correlationId: "corr-1" }));
    expect(result.correlationId).toBe("corr-1");
  });

  it("pass is false when any check fails", () => {
    const result = scoreCase(
      baseCase({ requiredFacts: ["missing fact"] }),
      observed(),
    );
    expect(result.pass).toBe(false);
    expect(result.checks.some((check) => !check.pass)).toBe(true);
  });
});
