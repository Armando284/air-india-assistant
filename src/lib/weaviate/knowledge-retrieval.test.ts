import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WeaviateClientInstance } from "./client";

const ensureKnowledgeCollectionMock = vi.fn();

vi.mock("./client", () => ({
  KNOWLEDGE_EMBEDDING_CONFIG: {
    vectorizer: "text2vec-weaviate",
    model: "Snowflake/snowflake-arctic-embed-l-v2.0",
    dimensions: 1024,
    distance: "cosine",
    vectorizedProperties: ["text"],
  },
  ensureKnowledgeCollection: (...args: unknown[]) =>
    ensureKnowledgeCollectionMock(...args),
}));

import { createWeaviateKnowledgeRetriever } from "./knowledge-retrieval";

const nearTextMock = vi.fn();
const getMock = vi.fn();

const collection = { query: { nearText: nearTextMock } };

const client = {
  collections: { get: getMock },
} as unknown as WeaviateClientInstance;

function weaviateObject(
  certainty: number | undefined,
  overrides: Record<string, string> = {},
) {
  return {
    properties: {
      chunk_id: "11111111-1111-4111-8111-111111111111",
      source_id: "air-india-cabin-baggage-allowance",
      source_url:
        "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
      source_title: "Cabin Baggage Allowance",
      retrieved_at: "2026-12-12",
      content_hash: "abc123",
      section_title: "Cabin baggage size and weight limits",
      language: "en",
      text: "Maximum weight is 7 kg / 15 lb.",
      embedding_model: "Snowflake/snowflake-arctic-embed-l-v2.0",
      ...overrides,
    },
    metadata: certainty === undefined ? {} : { certainty, distance: 1 - certainty },
  };
}

beforeEach(() => {
  vi.clearAllMocks();

  ensureKnowledgeCollectionMock.mockImplementation(
    async (_client: unknown, options?: { name?: string }) => ({
      name: options?.name ?? "Air_india_knowledge",
      created: false,
      vectorizer: "text2vec-weaviate",
      model: "Snowflake/snowflake-arctic-embed-l-v2.0",
      dimensions: 1024,
      distance: "cosine",
      vectorizedProperties: ["text"],
    }),
  );
  getMock.mockReturnValue(collection);
  nearTextMock.mockResolvedValue({ objects: [] });
});

describe("createWeaviateKnowledgeRetriever", () => {
  it("validates the collection with the ingestion vectorization config", async () => {
    await createWeaviateKnowledgeRetriever(client, { name: "custom_knowledge" });

    expect(ensureKnowledgeCollectionMock).toHaveBeenCalledWith(client, {
      name: "custom_knowledge",
    });
    expect(getMock).toHaveBeenCalledWith("custom_knowledge");
  });

  it("searches with nearText using the configured top-K, threshold, and timeout signal", async () => {
    nearTextMock.mockResolvedValue({ objects: [weaviateObject(0.74)] });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    const result = await retriever.retrieve("cabin baggage allowance");

    expect(result.status).toBe("ok");
    expect(nearTextMock).toHaveBeenCalledWith(
      "cabin baggage allowance",
      expect.objectContaining({
        limit: 8,
        certainty: 0.68,
        returnProperties: expect.arrayContaining(["chunk_id", "source_url", "text"]),
        returnMetadata: ["certainty", "distance"],
      }),
      expect.objectContaining({ abortSignal: expect.any(AbortSignal) }),
    );
  });

  it("returns chunks with provenance and score", async () => {
    nearTextMock.mockResolvedValue({ objects: [weaviateObject(0.74)] });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    const result = await retriever.retrieve("cabin baggage allowance");

    expect(result).toEqual({
      status: "ok",
      chunks: [
        expect.objectContaining({
          chunkId: "11111111-1111-4111-8111-111111111111",
          sourceUrl:
            "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
          sourceTitle: "Cabin Baggage Allowance",
          retrievedAt: "2026-12-12",
          contentHash: "abc123",
          sectionTitle: "Cabin baggage size and weight limits",
          embeddingModel: "Snowflake/snowflake-arctic-embed-l-v2.0",
          score: 0.74,
        }),
      ],
    });
  });

  it("drops results below the threshold even if the server returns them", async () => {
    nearTextMock.mockResolvedValue({
      objects: [weaviateObject(0.9), weaviateObject(0.5)],
    });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    const result = await retriever.retrieve("cabin baggage allowance");

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.chunks).toHaveLength(1);
      expect(result.chunks[0]?.score).toBe(0.9);
    }
  });

  it("returns no_evidence when nothing meets the threshold", async () => {
    nearTextMock.mockResolvedValue({ objects: [weaviateObject(0.6)] });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(
      retriever.retrieve("how do I get a refund?"),
    ).resolves.toEqual({ status: "no_evidence" });
  });

  it("returns no_evidence for an empty result set", async () => {
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(retriever.retrieve("anything")).resolves.toEqual({
      status: "no_evidence",
    });
  });

  it("drops results without certainty metadata", async () => {
    nearTextMock.mockResolvedValue({ objects: [weaviateObject(undefined)] });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(retriever.retrieve("anything")).resolves.toEqual({
      status: "no_evidence",
    });
  });

  it("fails visibly when a chunk was vectorized with a different model", async () => {
    nearTextMock.mockResolvedValue({
      objects: [weaviateObject(0.9, { embedding_model: "other-model" })],
    });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(retriever.retrieve("anything")).resolves.toEqual({
      status: "unavailable",
      reason: "invalid_response",
    });
  });

  it("maps abort failures to a timeout result", async () => {
    const abortError = new Error("The operation was aborted");
    abortError.name = "TimeoutError";
    nearTextMock.mockRejectedValue(abortError);
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(retriever.retrieve("anything")).resolves.toEqual({
      status: "unavailable",
      reason: "timeout",
    });
  });

  it("maps other Weaviate failures to a connection result", async () => {
    nearTextMock.mockRejectedValue(new Error("connect ECONNREFUSED"));
    const retriever = await createWeaviateKnowledgeRetriever(client);

    await expect(retriever.retrieve("anything")).resolves.toEqual({
      status: "unavailable",
      reason: "connection",
    });
  });

  it("honors per-call top-K and threshold overrides", async () => {
    nearTextMock.mockResolvedValue({ objects: [weaviateObject(0.55)] });
    const retriever = await createWeaviateKnowledgeRetriever(client);

    const result = await retriever.retrieve("anything", {
      topK: 3,
      minScore: 0.5,
    });

    expect(result.status).toBe("ok");
    expect(nearTextMock).toHaveBeenCalledWith(
      "anything",
      expect.objectContaining({ limit: 3, certainty: 0.5 }),
      expect.anything(),
    );
  });

  it("rejects factory creation when collection validation fails", async () => {
    ensureKnowledgeCollectionMock.mockRejectedValue(
      new Error("Collection uses a different configuration"),
    );

    await expect(createWeaviateKnowledgeRetriever(client)).rejects.toThrowError(
      "different configuration",
    );
  });
});
