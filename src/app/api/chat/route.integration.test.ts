import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
  createWeaviateKnowledgeRetriever: vi.fn(),
  withWeaviateClient: vi.fn(),
}));

vi.mock("ai", () => ({ generateText: mocks.generateText }));
vi.mock("@/lib/weaviate/knowledge-retrieval", () => ({
  createWeaviateKnowledgeRetriever: mocks.createWeaviateKnowledgeRetriever,
}));
vi.mock("@/lib/weaviate/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/weaviate/client")>();
  return { ...actual, withWeaviateClient: mocks.withWeaviateClient };
});

process.env.GROQ_API_KEY = "test-groq-key";
process.env.WEAVIATE_URL = "https://weaviate.test";
process.env.WEAVIATE_API_KEY = "test-weaviate-key";
process.env.WEAVIATE_COLLECTION = "test-collection";

import { WeaviateConfigurationError } from "@/lib/weaviate/client";
import { MAX_HISTORY_MESSAGES, POST } from "./route";
import type { SuccessBody } from "./route";
import type { ChatRequestMessage, FlightResult } from "@/features/chat/types";
import type { RetrievedChunk } from "@/features/knowledge/retrieval/types";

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
} satisfies RetrievedChunk;

type ChatApiErrorBody = {
  ok: false;
  error: string;
  correlationId: string;
};

type ChatApiResponseBody = SuccessBody | ChatApiErrorBody;

function userMessage(id: string, content: string): ChatRequestMessage {
  return { id, role: "user", content, createdAt: "2026-12-11T00:00:00.000Z" };
}

function assistantMessage(
  id: string,
  content: string,
  flightResults?: FlightResult[],
): ChatRequestMessage {
  return {
    id,
    role: "assistant",
    content,
    createdAt: "2026-12-11T00:01:00.000Z",
    ...(flightResults ? { metadata: { flightResults } } : {}),
  };
}

function createRequest(body: unknown): Request {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function postChat(body: unknown) {
  const response = await POST(createRequest(body));
  const json = (await response.json()) as ChatApiResponseBody;
  return { response, json };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createWeaviateKnowledgeRetriever.mockResolvedValue({
    retrieve: async () => ({ status: "ok", chunks: [retrievedChunk] }),
  });
  mocks.generateText.mockResolvedValue({
    text: "Cabin baggage allowance is one piece.",
  });
  mocks.withWeaviateClient.mockImplementation(
    async (operation: (client: unknown) => Promise<unknown>) =>
      operation({}),
  );
});

describe("POST /api/chat with mocked LLM provider", () => {
  it("routes a policy question through RAG and grounded generation", async () => {
    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "What is the cabin baggage allowance?"),
    });

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.content).toBe("Cabin baggage allowance is one piece.");
      expect(json.sources?.[0]).toMatchObject({
        title: "Cabin Baggage Allowance",
      });
    }
    expect(mocks.generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        system: expect.stringContaining("Maximum weight is 7 kg"),
      }),
    );
  });

  it("flags truncated policy responses when the model hits the output limit", async () => {
    mocks.generateText.mockResolvedValue({
      text: "Cabin baggage allowance is one piece.",
      finishReason: "length",
    });

    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "What is the cabin baggage allowance?"),
    });

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.content).toBe("Cabin baggage allowance is one piece.");
      expect(json.truncated).toBe(true);
    }
  });

  it("returns a controlled provider_unavailable error when the LLM fails", async () => {
    mocks.generateText.mockRejectedValue(
      new Error("Groq rate limit exceeded"),
    );

    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "What is the cabin baggage allowance?"),
    });

    expect(response.status).toBe(503);
    expect(json.ok).toBe(false);
    if (!json.ok) {
      expect(json.error).toContain("temporarily unavailable");
      expect(json.correlationId).toEqual(expect.any(String));
    }
  });

  it("returns a controlled missing_configuration error when Weaviate is unconfigured", async () => {
    mocks.withWeaviateClient.mockImplementation(() => {
      throw new WeaviateConfigurationError("Weaviate is not configured");
    });

    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "What is the cabin baggage allowance?"),
    });

    expect(response.status).toBe(503);
    expect(json.ok).toBe(false);
    if (!json.ok) {
      expect(json.error).toContain("temporarily unavailable");
    }
  });

  it("returns a controlled retrieval_unavailable error when Weaviate retrieval fails", async () => {
    mocks.createWeaviateKnowledgeRetriever.mockResolvedValue({
      retrieve: async () => ({ status: "unavailable", reason: "connection" }),
    });

    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "What is the cabin baggage allowance?"),
    });

    expect(response.status).toBe(503);
    expect(json.ok).toBe(false);
    if (!json.ok) {
      expect(json.error).toContain("temporarily unavailable");
    }
  });
});

describe("POST /api/chat flight search and follow-up", () => {
  it("returns sample flights for a DEL to BOM search with a relative date", async () => {
    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage(
        "m1",
        "Show flights from Delhi to Mumbai tomorrow",
      ),
    });

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.flightResults?.length).toBeGreaterThan(0);
      for (const flight of json.flightResults ?? []) {
        expect(flight.isMockData).toBe(true);
        expect(flight.origin).toBe("DEL");
        expect(flight.destination).toBe("BOM");
      }
    }
  });

  it("resolves a follow-up flight reference against structured results", async () => {
    const search = await postChat({
      messages: [],
      currentMessage: userMessage(
        "m1",
        "Show flights from Delhi to Mumbai tomorrow",
      ),
    });
    expect(search.response.status).toBe(200);
    if (search.json.ok !== true) {
      throw new Error("flight search expected to succeed");
    }
    const flights = search.json.flightResults ?? [];
    expect(flights.length).toBeGreaterThan(0);

    const followUp = await postChat({
      messages: [
        userMessage("u1", "Show flights from Delhi to Mumbai tomorrow"),
        assistantMessage("a1", "Flights found.", flights),
      ],
      currentMessage: userMessage("u2", "What is the flight AI101?"),
    });

    expect(followUp.response.status).toBe(200);
    expect(followUp.json.ok).toBe(true);
    if (followUp.json.ok) {
      expect(followUp.json.content).toContain("AI101");
      expect(followUp.json.flightResults).toEqual(flights);
    }
  });

  it("resolves a follow-up after truncating older history", async () => {
    const search = await postChat({
      messages: [],
      currentMessage: userMessage(
        "m1",
        "Show flights from Delhi to Mumbai tomorrow",
      ),
    });
    expect(search.response.status).toBe(200);
    if (search.json.ok !== true) {
      throw new Error("flight search expected to succeed");
    }
    const flights = search.json.flightResults ?? [];
    expect(flights.length).toBeGreaterThan(0);

    const filler = Array.from(
      { length: MAX_HISTORY_MESSAGES + 10 },
      (_, index) => userMessage(`filler-${index}`, "hello"),
    );
    const history = [
      ...filler,
      userMessage("u1", "Show flights from Delhi to Mumbai tomorrow"),
      assistantMessage("a1", "Flights found.", flights),
    ];
    expect(history.length).toBeGreaterThan(MAX_HISTORY_MESSAGES);

    const followUp = await postChat({
      messages: history,
      currentMessage: userMessage("u2", "What is the flight AI101?"),
    });

    expect(followUp.response.status).toBe(200);
    expect(followUp.json.ok).toBe(true);
    if (followUp.json.ok) {
      expect(followUp.json.content).toContain("AI101");
      expect(followUp.json.flightResults).toEqual(flights);
    }
  });
});

describe("E2E critical user flows", () => {
  it("returns honest no-answer guidance when policy evidence is missing", async () => {
    mocks.createWeaviateKnowledgeRetriever.mockResolvedValue({
      retrieve: async () => ({ status: "no_evidence" }),
    });

    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage(
        "m1",
        "What is the refund policy for cancelled tickets?",
      ),
    });

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.content).toContain("I couldn't find enough information");
      expect(json.sources).toBeUndefined();
    }
  });

  it("handles an unsupported booking request within the assistant scope", async () => {
    const { response, json } = await postChat({
      messages: [],
      currentMessage: userMessage("m1", "Book a flight for me"),
    });

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    if (json.ok) {
      expect(json.content).toContain("I can't book");
    }
  });
});
