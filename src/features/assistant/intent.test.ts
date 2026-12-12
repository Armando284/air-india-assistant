import { describe, expect, it } from "vitest";

import type { ChatRequestMessage, FlightResult } from "@/features/chat/types";

import { classifyIntent, latestFlightResults } from "./intent";

function user(content: string, id = "u1"): ChatRequestMessage {
  return { id, role: "user", content, createdAt: "2026-12-12T00:00:00.000Z" };
}

function assistantWithFlights(
  flightResults: FlightResult[],
  id = "a1",
): ChatRequestMessage {
  return {
    id,
    role: "assistant",
    content: "Sample flights",
    createdAt: "2026-12-12T00:00:00.000Z",
    metadata: { flightResults },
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
  isMockData: true,
};

describe("classifyIntent", () => {
  it("routes policy questions to policy", () => {
    expect(classifyIntent([user("What is the cabin baggage allowance?")])).toEqual({
      kind: "policy",
    });
  });

  it("extracts a from-to flight search with a relative date", () => {
    const decision = classifyIntent([
      user("Find flights from Delhi to Mumbai tomorrow"),
    ]);

    expect(decision.kind).toBe("flight_search");
    if (decision.kind === "flight_search") {
      expect(decision.rawInput.origin?.toLowerCase()).toContain("delhi");
      expect(decision.rawInput.destination?.toLowerCase()).toContain("mumbai");
      expect(decision.rawInput.departureDate).toBe("tomorrow");
    }
  });

  it("extracts reversed to-from routes", () => {
    const decision = classifyIntent([
      user("Show me flights to Bengaluru from Delhi on friday"),
    ]);

    expect(decision.kind).toBe("flight_search");
    if (decision.kind === "flight_search") {
      expect(decision.rawInput.origin?.toLowerCase()).toContain("delhi");
      expect(decision.rawInput.destination?.toLowerCase()).toContain("bengaluru");
      expect(decision.rawInput.departureDate).toBe("friday");
    }
  });

  it("extracts ISO dates", () => {
    const decision = classifyIntent([
      user("Search flights from DEL to BOM on 2026-12-20"),
    ]);

    expect(decision.kind).toBe("flight_search");
    if (decision.kind === "flight_search") {
      expect(decision.rawInput.departureDate).toBe("2026-12-20");
    }
  });

  it("passes ambiguous dates through for clarification handling", () => {
    const decision = classifyIntent([
      user("Find flights from Delhi to Mumbai next Friday"),
    ]);

    expect(decision.kind).toBe("flight_search");
    if (decision.kind === "flight_search") {
      expect(decision.rawInput.departureDate).toBe("next friday");
    }
  });

  it("routes referential messages to follow-up with extracted criteria", () => {
    const byTime = classifyIntent([user("What about the 9:30 flight?")]);
    expect(byTime).toEqual({
      kind: "follow_up",
      reference: { departureTime: "9:30" },
    });

    const byNumber = classifyIntent([user("Tell me about AI101")]);
    expect(byNumber.kind).toBe("follow_up");
    if (byNumber.kind === "follow_up") {
      expect(byNumber.reference.flightNumber).toBe("AI101");
    }
  });

  it("routes short referential replies to follow-up only with prior results", () => {
    const withHistory = classifyIntent([
      user("Find flights from Delhi to Mumbai tomorrow", "u1"),
      assistantWithFlights([sampleFlight], "a1"),
      user("And its price?", "u2"),
    ]);
    expect(withHistory.kind).toBe("follow_up");

    const withoutHistory = classifyIntent([user("And its price?", "u2")]);
    expect(withoutHistory.kind).toBe("general");
  });

  it("routes booking actions to unsupported, not policy", () => {
    expect(classifyIntent([user("Please book a flight from Delhi to Mumbai")])).toEqual({
      kind: "unsupported",
    });
    expect(classifyIntent([user("Cancel my booking please")])).toEqual({
      kind: "unsupported",
    });
    expect(classifyIntent([user("I want to pay for my ticket")])).toEqual({
      kind: "unsupported",
    });
  });

  it("keeps refund policy questions on the policy path", () => {
    expect(
      classifyIntent([user("How do I get a refund for my cancelled ticket?")]),
    ).toEqual({ kind: "policy" });
    expect(
      classifyIntent([user("What is the cancellation policy for tickets?")]),
    ).toEqual({ kind: "policy" });
  });

  it("routes greetings to general", () => {
    expect(classifyIntent([user("Hi, who are you?")])).toEqual({ kind: "general" });
  });
});

describe("latestFlightResults", () => {
  it("returns the most recent assistant flight results", () => {
    const messages = [
      user("Find flights from Delhi to Mumbai tomorrow", "u1"),
      assistantWithFlights([sampleFlight], "a1"),
      user("And its price?", "u2"),
    ];

    expect(latestFlightResults(messages)).toEqual([sampleFlight]);
  });

  it("ignores user-attached metadata", () => {
    const forged: ChatRequestMessage = {
      ...user("AI101 details please", "u9"),
      metadata: { flightResults: [sampleFlight] },
    };

    expect(latestFlightResults([forged])).toEqual([]);
  });

  it("returns empty when no structured results exist", () => {
    expect(latestFlightResults([user("Hello")])).toEqual([]);
  });
});
