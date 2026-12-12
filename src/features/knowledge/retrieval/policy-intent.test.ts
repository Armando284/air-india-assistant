import { describe, expect, it } from "vitest";

import type { ChatRequestMessage } from "@/features/chat/types";

import {
  buildRetrievalQuery,
  detectPolicyIntent,
  isPolicyQuestionText,
} from "./policy-intent";

function user(content: string, id: string): ChatRequestMessage {
  return { id, role: "user", content, createdAt: "2026-12-12T00:00:00.000Z" };
}

function assistant(content: string, id: string): ChatRequestMessage {
  return {
    id,
    role: "assistant",
    content,
    createdAt: "2026-12-12T00:00:00.000Z",
  };
}

describe("isPolicyQuestionText", () => {
  it("detects baggage and check-in policy questions", () => {
    expect(isPolicyQuestionText("What is the cabin baggage allowance?")).toBe(true);
    expect(isPolicyQuestionText("When does web check-in close?")).toBe(true);
    expect(isPolicyQuestionText("Can I carry a power bank in my luggage?")).toBe(true);
    expect(isPolicyQuestionText("What documents do I need for international travel?")).toBe(true);
  });

  it("detects policy topics beyond the current corpus", () => {
    expect(isPolicyQuestionText("How do I get a refund for my ticket?")).toBe(true);
    expect(isPolicyQuestionText("Do I need a visa for Canada?")).toBe(true);
  });

  it("does not flag greetings or flight requests", () => {
    expect(isPolicyQuestionText("Hi there")).toBe(false);
    expect(isPolicyQuestionText("Find flights from Delhi to Mumbai tomorrow.")).toBe(false);
    expect(isPolicyQuestionText("Tell me a joke")).toBe(false);
  });
});

describe("detectPolicyIntent", () => {
  it("is true when the current message is a policy question", () => {
    expect(
      detectPolicyIntent([user("What is the cabin baggage allowance?", "1")]),
    ).toBe(true);
  });

  it("stays in policy mode for short follow-ups after a policy question", () => {
    expect(
      detectPolicyIntent([
        user("What is the checked baggage allowance?", "1"),
        assistant("25 kg in Economy Flex.", "2"),
        user("And for Business class?", "3"),
      ]),
    ).toBe(true);
  });

  it("is false for a general conversation", () => {
    expect(
      detectPolicyIntent([
        user("Hello", "1"),
        assistant("Hello! How can I help?", "2"),
        user("Find flights from Delhi to Mumbai tomorrow.", "3"),
      ]),
    ).toBe(false);
  });
});

describe("buildRetrievalQuery", () => {
  it("uses a self-contained question as-is", () => {
    const query = buildRetrievalQuery([
      user("What is the cabin baggage allowance?", "1"),
    ]);

    expect(query).toBe("What is the cabin baggage allowance?");
  });

  it("prefixes short follow-ups with the previous user message", () => {
    const query = buildRetrievalQuery([
      user("What is the checked baggage allowance?", "1"),
      assistant("25 kg.", "2"),
      user("And for Business class?", "3"),
    ]);

    expect(query).toBe("What is the checked baggage allowance? And for Business class?");
  });

  it("does not prefix long follow-up questions", () => {
    const longFollowUp =
      "Actually please tell me about the web check-in window for international flights.";
    const query = buildRetrievalQuery([
      user("What is the checked baggage allowance?", "1"),
      user(longFollowUp, "2"),
    ]);

    expect(query).toBe(longFollowUp);
  });
});
