import { describe, expect, it } from "vitest";

import {
  chatMessageSchema,
  chatRequestSchema,
  chatRoleSchema,
} from "./types";

describe("chat message types", () => {
  it("accepts a user message with required fields", () => {
    const result = chatMessageSchema.safeParse({
      id: "msg-1",
      role: "user",
      content: "What is the baggage allowance?",
      createdAt: "2026-12-11T00:00:00.000Z",
    });

    expect(result.success).toBe(true);
  });

  it("accepts an assistant message with metadata", () => {
    const result = chatMessageSchema.safeParse({
      id: "msg-2",
      role: "assistant",
      content: "Here is a sample result.",
      createdAt: "2026-12-11T00:00:01.000Z",
      metadata: {
        sources: [{ title: "Baggage policy", url: "https://example.com/policy" }],
        flightResults: [
          {
            id: "f1",
            flightNumber: "AI101",
            origin: "DEL",
            destination: "BOM",
            departureTime: "2026-12-12T09:30:00.000Z",
            arrivalTime: "2026-12-12T11:45:00.000Z",
            duration: "PT2H15M",
            status: "scheduled",
            isMockData: true,
          },
        ],
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects unsupported roles", () => {
    expect(chatRoleSchema.safeParse("system").success).toBe(false);
    expect(chatRoleSchema.safeParse("tool").success).toBe(false);
    expect(
      chatMessageSchema.safeParse({
        id: "msg-3",
        role: "system",
        content: "hidden",
        createdAt: "2026-12-11T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });

  it("validates chat request payload shape", () => {
    const result = chatRequestSchema.safeParse({
      messages: [
        {
          id: "msg-1",
          role: "user",
          content: "Find flights from DEL to BOM tomorrow",
          createdAt: "2026-12-11T00:00:00.000Z",
        },
      ],
      currentMessage: {
        id: "msg-2",
        role: "user",
        content: "What about the 9:30 flight?",
        createdAt: "2026-12-11T00:01:00.000Z",
      },
    });

    expect(result.success).toBe(true);
  });

  it("rejects request when currentMessage is not a user message", () => {
    const result = chatRequestSchema.safeParse({
      messages: [],
      currentMessage: {
        id: "msg-2",
        role: "assistant",
        content: "Hi",
        createdAt: "2026-12-11T00:01:00.000Z",
      },
    });

    expect(result.success).toBe(false);
  });
});
