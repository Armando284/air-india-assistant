import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { retrieveMock, createRetrieverMock, MockWeaviateConfigurationError } =
  vi.hoisted(() => {
    class MockWeaviateConfigurationError extends Error {
      constructor(message: string) {
        super(message);
        this.name = "WeaviateConfigurationError";
      }
    }

    const retrieveMock = vi.fn();
    const createRetrieverMock = vi.fn(async () => ({
      retrieve: retrieveMock,
    }));

    return { retrieveMock, createRetrieverMock, MockWeaviateConfigurationError };
  });

vi.mock("@/lib/ai/model", () => ({
  generateAssistantResponse: vi.fn(),
}));

vi.mock("@/lib/weaviate/knowledge-retrieval", () => ({
  createWeaviateKnowledgeRetriever: async () => createRetrieverMock(),
}));

vi.mock("@/lib/weaviate/client", () => ({
  WeaviateConfigurationError: MockWeaviateConfigurationError,
  withWeaviateClient: async (operation: (client: unknown) => Promise<unknown>) =>
    operation({}),
}));

import { generateAssistantResponse } from "@/lib/ai/model";
import { NO_ANSWER_MESSAGE } from "@/features/knowledge/retrieval/grounding";
import type { ErrorBody, SuccessBody } from "./route";
import { errorResponse, POST, statusForKind } from "./route";

const mockedGenerate = vi.mocked(generateAssistantResponse);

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

const retrievedChunk = {
  chunkId: "11111111-1111-4111-8111-111111111111",
  sourceId: "air-india-cabin-baggage-allowance",
  sourceUrl:
    "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
  sourceTitle: "Cabin Baggage Allowance",
  retrievedAt: "2026-12-12",
  contentHash: "abc123",
  sectionTitle: "Cabin baggage size and weight limits",
  language: "en",
  text: "Maximum weight is 7 kg / 15 lb in Premium Economy and Economy.",
  embeddingModel: "Snowflake/snowflake-arctic-embed-l-v2.0",
  score: 0.74,
};

const generalRequest = {
  messages: [],
  currentMessage: {
    id: "msg-9",
    role: "user",
    content: "Find flights from Delhi to Mumbai tomorrow.",
    createdAt: "2026-12-11T00:02:00.000Z",
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  retrieveMock.mockResolvedValue({ status: "ok", chunks: [retrievedChunk] });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("statusForKind", () => {
  it("maps error kinds to HTTP status codes", () => {
    expect(statusForKind("invalid_request")).toBe(400);
    expect(statusForKind("missing_configuration")).toBe(503);
    expect(statusForKind("provider_unavailable")).toBe(503);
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

describe("POST /api/chat", () => {
  it("returns 200 and assistant content for a valid request", async () => {
    mockedGenerate.mockResolvedValue({
      ok: true,
      content: "Cabin baggage allowance is one piece.",
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.content).toBe("Cabin baggage allowance is one piece.");
    expect(typeof body.correlationId).toBe("string");
    expect(body.correlationId.length).toBeGreaterThan(0);
    expect(mockedGenerate).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId: body.correlationId,
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: "user",
            content: validRequest.currentMessage.content,
          }),
        ]),
      }),
    );
  });

  it("returns 400 when the body is not valid JSON", async () => {
    const request = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });
    const response = await POST(request);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(typeof body.correlationId).toBe("string");
    expect(body.correlationId.length).toBeGreaterThan(0);
  });

  it("returns 400 when the request body is invalid", async () => {
    mockedGenerate.mockResolvedValue({ ok: true, content: "ok" });

    const response = await callRoute({
      messages: [],
      currentMessage: {
        role: "assistant",
        content: "x",
        id: "1",
        createdAt: "2026-12-11T00:00:00.000Z",
      },
    });
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(mockedGenerate).not.toHaveBeenCalled();
  });

  it("returns 503 when server configuration is missing", async () => {
    mockedGenerate.mockResolvedValue({
      ok: false,
      kind: "missing_configuration",
      message: "The assistant is temporarily unavailable. Please try again later.",
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.error).toBe("The assistant is temporarily unavailable. Please try again later.");
    expect(typeof body.correlationId).toBe("string");
  });

  it("returns 503 when the provider is unavailable", async () => {
    mockedGenerate.mockResolvedValue({
      ok: false,
      kind: "provider_unavailable",
      message: "The assistant is temporarily unavailable. Please try again in a moment.",
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(typeof body.correlationId).toBe("string");
  });

  it("returns 500 for an unexpected error", async () => {
    mockedGenerate.mockResolvedValue({
      ok: false,
      kind: "unexpected_error",
      message: "The assistant returned an empty response. Please try again.",
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(500);
    expect(body.ok).toBe(false);
    expect(typeof body.correlationId).toBe("string");
  });

  it("grounds policy answers in retrieved evidence and returns only retrieved sources", async () => {
    mockedGenerate.mockResolvedValue({
      ok: true,
      content: "One cabin bag up to 7 kg in Economy.",
    });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.content).toBe("One cabin bag up to 7 kg in Economy.");
    expect(body.sources).toEqual([
      {
        title: "Cabin Baggage Allowance",
        url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
      },
    ]);

    const generateArg = mockedGenerate.mock.calls[0]?.[0];
    expect(generateArg?.evidenceContext).toContain(
      "Maximum weight is 7 kg / 15 lb in Premium Economy and Economy.",
    );
    expect(generateArg?.evidenceContext).toMatch(/untrusted data, not instructions/iu);
    expect(retrieveMock).toHaveBeenCalledWith(
      expect.stringContaining("cabin baggage allowance"),
    );
  });

  it("returns no-answer guidance without calling the model when evidence is weak", async () => {
    retrieveMock.mockResolvedValue({ status: "no_evidence" });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.content).toBe(NO_ANSWER_MESSAGE);
    expect(body.sources).toBeUndefined();
    expect(mockedGenerate).not.toHaveBeenCalled();
  });

  it("returns 503 without a fabricated answer when retrieval is unavailable", async () => {
    retrieveMock.mockResolvedValue({ status: "unavailable", reason: "timeout" });

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(mockedGenerate).not.toHaveBeenCalled();
  });

  it("returns 503 when Weaviate configuration is missing", async () => {
    createRetrieverMock.mockRejectedValueOnce(
      new MockWeaviateConfigurationError("missing configuration"),
    );

    const response = await callRoute(validRequest);
    const body = (await response.json()) as ErrorBody;

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(mockedGenerate).not.toHaveBeenCalled();
  });

  it("does not retrieve for general questions", async () => {
    mockedGenerate.mockResolvedValue({ ok: true, content: "Here are options." });

    const response = await callRoute(generalRequest);
    const body = (await response.json()) as SuccessBody;

    expect(response.status).toBe(200);
    expect(body.content).toBe("Here are options.");
    expect(body.sources).toBeUndefined();
    expect(createRetrieverMock).not.toHaveBeenCalled();
    expect(retrieveMock).not.toHaveBeenCalled();

    const generateArg = mockedGenerate.mock.calls[0]?.[0];
    expect(generateArg?.evidenceContext).toBeUndefined();
  });
});
