import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const orchestrateMock = vi.hoisted(() => vi.fn());

vi.mock("@/features/assistant/orchestrator", () => ({
  orchestrateChatRequest: (...args: unknown[]) => orchestrateMock(...args),
}));

import type { OrchestratorResult } from "@/features/assistant/orchestrator";
import type { ErrorBody, SuccessBody } from "./route";
import {
  errorResponse,
  MAX_HISTORY_MESSAGES,
  POST,
  statusForKind,
  truncateHistory,
} from "./route";

const validRequest = {
  messages: [
    {
      id: "msg-1",
      role: "user",
      content: "What is the cabin baggage allowance?",
      createdAt: "2026-12-11T00:00:00.000Z",
    },
  ],
  currentMessage: {
    id: "msg-2",
    role: "user",
    content: "What is the cabin baggage allowance?",
    createdAt: "2026-12-11T00:01:00.000Z",
  },
};

function createRequest(body: unknown): Request {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function callRoute(body: unknown) {
  return POST(createRequest(body));
}

beforeEach(() => {
  vi.clearAllMocks();
  orchestrateMock.mockResolvedValue({
    ok: true,
    content: "Cabin baggage allowance is one piece.",
    intent: "policy",
  } satisfies OrchestratorResult);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("statusForKind", () => {
  it("maps orchestrator error kinds to HTTP status codes", () => {
    expect(statusForKind("invalid_request")).toBe(400);
    expect(statusForKind("missing_configuration")).toBe(503);
    expect(statusForKind("provider_unavailable")).toBe(503);
    expect(statusForKind("retrieval_unavailable")).toBe(503);
    expect(statusForKind("flight_search_unavailable")).toBe(503);
    expect(statusForKind("unexpected_error")).toBe(500);
  });
});

describe("errorResponse", () => {
  it("returns a JSON error body with the configured status and no-store cache", async () => {
    const response = errorResponse("provider_unavailable", "unavailable", "corr-1");
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body.ok).toBe(false);
    expect(body.error).toBe("unavailable");
    expect(body.correlationId).toBe("corr-1");
  });
});

describe("truncateHistory", () => {
  function history(length: number): string[] {
    return Array.from({ length }, (_, index) => `msg-${index}`);
  }

  it("returns history unchanged at or below the bound", () => {
    const atBound = history(MAX_HISTORY_MESSAGES);
    const belowBound = history(MAX_HISTORY_MESSAGES - 1);

    expect(truncateHistory(atBound)).toEqual(atBound);
    expect(truncateHistory(belowBound)).toEqual(belowBound);
  });

  it("drops the oldest message just above the bound", () => {
    const overBound = history(MAX_HISTORY_MESSAGES + 1);

    const result = truncateHistory(overBound);

    expect(result).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(result[0]).toBe(`msg-1`);
    expect(result.at(-1)).toBe(`msg-${MAX_HISTORY_MESSAGES}`);
  });

  it("keeps only the most recent messages far above the bound", () => {
    const farOverBound = history(MAX_HISTORY_MESSAGES * 3);

    const result = truncateHistory(farOverBound);

    expect(result).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(result[0]).toBe(`msg-${MAX_HISTORY_MESSAGES * 2}`);
    expect(result.at(-1)).toBe(`msg-${MAX_HISTORY_MESSAGES * 3 - 1}`);
  });

  it("does not mutate the source array", () => {
    const overBound = history(MAX_HISTORY_MESSAGES + 5);
    const snapshot = [...overBound];

    truncateHistory(overBound);

    expect(overBound).toEqual(snapshot);
  });
});

describe("POST /api/chat", () => {
  it("returns 200 and orchestrator content for a valid request", async () => {
    const response = await callRoute(validRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.content).toBe("Cabin baggage allowance is one piece.");
    expect(typeof body.correlationId).toBe("string");
    expect(orchestrateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId: body.correlationId,
        currentMessage: expect.objectContaining({
          content: validRequest.currentMessage.content,
        }),
        messages: expect.arrayContaining([
          expect.objectContaining({ id: "msg-1" }),
        ]),
      }),
    );
  });

  it("passes sources and flight results through to the success body", async () => {
    orchestrateMock.mockResolvedValue({
      ok: true,
      content: "Sample flights",
      intent: "flight_search",
      sources: [
        { title: "Cabin Baggage Allowance", url: "https://example.com/baggage" },
      ],
      flightResults: [
        {
          id: "f1",
          flightNumber: "AI101",
          origin: "DEL",
          destination: "BOM",
          departureTime: "2026-12-12T06:00:00+05:30",
          arrivalTime: "2026-12-12T08:15:00+05:30",
          duration: "PT2H15M",
          status: "scheduled",
          isMockData: true,
        },
      ],
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.sources).toHaveLength(1);
    expect(body.flightResults?.[0]?.flightNumber).toBe("AI101");
  });

  it("returns 400 when the body is not valid JSON", async () => {
    const request = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });
    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(orchestrateMock).not.toHaveBeenCalled();
  });

  it("returns 400 when the request body is invalid", async () => {
    const response = await callRoute({
      messages: [],
      currentMessage: {
        role: "assistant",
        content: "x",
        id: "1",
        createdAt: "2026-12-11T00:00:00.000Z",
      },
    });

    expect(response.status).toBe(400);
    expect(orchestrateMock).not.toHaveBeenCalled();
  });

  it("truncates oldest history when it exceeds the bound", async () => {
    const messages = Array.from(
      { length: MAX_HISTORY_MESSAGES + 1 },
      (_, index) => ({
        id: `msg-${index}`,
        role: "user",
        content: "hello",
        createdAt: "2026-12-11T00:00:00.000Z",
      }),
    );

    const response = await callRoute({ messages, currentMessage: validRequest.currentMessage });

    expect(response.status).toBe(200);
    expect(orchestrateMock).toHaveBeenCalledTimes(1);
    const passed = orchestrateMock.mock.calls[0][0];
    expect(passed.messages).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(passed.messages[0].id).toBe("msg-1");
    expect(passed.messages.at(-1).id).toBe(`msg-${MAX_HISTORY_MESSAGES}`);
    expect(passed.currentMessage).toEqual(validRequest.currentMessage);
  });

  it("accepts history exactly at the bound", async () => {
    const messages = Array.from({ length: MAX_HISTORY_MESSAGES }, (_, index) => ({
      id: `msg-${index}`,
      role: "user",
      content: "hello",
      createdAt: "2026-12-11T00:00:00.000Z",
    }));

    const response = await callRoute({ messages, currentMessage: validRequest.currentMessage });

    expect(response.status).toBe(200);
    expect(orchestrateMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["missing_configuration", 503],
    ["provider_unavailable", 503],
    ["retrieval_unavailable", 503],
    ["flight_search_unavailable", 503],
    ["unexpected_error", 500],
  ] as const)("maps %s orchestrator errors to HTTP %s", async (kind, status) => {
    orchestrateMock.mockResolvedValue({
      ok: false,
      kind,
      message: "controlled failure",
    } satisfies OrchestratorResult);

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(status);
    expect(body.ok).toBe(false);
    expect(body.error).toBe("controlled failure");
    expect(typeof body.correlationId).toBe("string");
  });
});
