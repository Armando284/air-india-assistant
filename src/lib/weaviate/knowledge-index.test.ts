import { beforeEach, describe, expect, it, vi } from "vitest";

import type { KnowledgeChunk } from "@/features/knowledge/ingestion/types";

import type { WeaviateClientInstance } from "./client";

const ensureKnowledgeCollectionMock = vi.fn();
const assertVectorDimensionsMock = vi.fn();

vi.mock("./client", () => ({
  KNOWLEDGE_EMBEDDING_CONFIG: {
    vectorizer: "text2vec-weaviate",
    model: "test-model",
    dimensions: 1024,
    distance: "cosine",
    vectorizedProperties: ["text"],
  },
  ensureKnowledgeCollection: (...args: unknown[]) =>
    ensureKnowledgeCollectionMock(...args),
  assertVectorDimensions: (...args: unknown[]) =>
    assertVectorDimensionsMock(...args),
}));

import {
  KNOWLEDGE_INDEX_PAGE_SIZE,
  createWeaviateKnowledgeIndex,
} from "./knowledge-index";

const fetchObjectsMock = vi.fn();
const insertMock = vi.fn();
const deleteByIdMock = vi.fn();
const deleteManyMock = vi.fn();
const byPropertyMock = vi.fn();
const getMock = vi.fn();

const collection = {
  query: { fetchObjects: fetchObjectsMock },
  data: {
    insert: insertMock,
    deleteById: deleteByIdMock,
    deleteMany: deleteManyMock,
  },
  filter: { byProperty: byPropertyMock },
};

const client = {
  collections: { get: getMock },
} as unknown as WeaviateClientInstance;

const chunk: KnowledgeChunk = {
  chunkId: "11111111-1111-4111-8111-111111111111",
  sourceId: "source-a",
  sourceUrl: "https://example.com/a",
  sourceTitle: "Source A",
  retrievedAt: "2026-12-12",
  contentHash: "content-hash",
  sectionTitle: "Section",
  language: "en",
  text: "Section\n\nBody.",
  embeddingModel: "test-model",
};

beforeEach(() => {
  vi.clearAllMocks();

  ensureKnowledgeCollectionMock.mockImplementation(
    async (_client: unknown, options?: { name?: string }) => ({
      name: options?.name ?? "air_india_knowledge",
      created: false,
      vectorizer: "text2vec-weaviate",
      model: "test-model",
      dimensions: 1024,
      distance: "cosine",
      vectorizedProperties: ["text"],
    }),
  );
  getMock.mockReturnValue(collection);
  byPropertyMock.mockReturnValue({ equal: vi.fn() });
  fetchObjectsMock.mockResolvedValue({ objects: [] });
  insertMock.mockResolvedValue(chunk.chunkId);
  deleteByIdMock.mockResolvedValue(true);
  deleteManyMock.mockResolvedValue({ failed: 0, matches: 0, successful: 0 });
});

describe("createWeaviateKnowledgeIndex", () => {
  it("ensures the collection and uses its resolved name", async () => {
    await createWeaviateKnowledgeIndex(client, { name: "custom_knowledge" });

    expect(ensureKnowledgeCollectionMock).toHaveBeenCalledWith(client, {
      name: "custom_knowledge",
    });
    expect(getMock).toHaveBeenCalledWith("custom_knowledge");
  });

  it("lists existing chunks for a source with a source_id filter", async () => {
    const equalMock = vi.fn();
    byPropertyMock.mockReturnValue({ equal: equalMock });
    fetchObjectsMock.mockResolvedValue({
      objects: [
        {
          properties: {
            chunk_id: "chunk-1",
            content_hash: "hash-1",
          },
        },
      ],
    });
    const index = await createWeaviateKnowledgeIndex(client);

    const result = await index.listBySource("source-a");

    expect(result).toEqual([{ chunkId: "chunk-1", contentHash: "hash-1" }]);
    expect(byPropertyMock).toHaveBeenCalledWith("source_id");
    expect(equalMock).toHaveBeenCalledWith("source-a");
    expect(fetchObjectsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: KNOWLEDGE_INDEX_PAGE_SIZE,
        returnProperties: ["chunk_id", "content_hash"],
      }),
    );
  });

  it("lists chunks across cursor pages", async () => {
    const firstPage = Array.from({ length: KNOWLEDGE_INDEX_PAGE_SIZE }, (_, index) => ({
      uuid: `uuid-${index}`,
      properties: {
        chunk_id: `chunk-${index}`,
        content_hash: `hash-${index}`,
      },
    }));
    const lastUuid = firstPage[firstPage.length - 1]?.uuid;
    fetchObjectsMock
      .mockResolvedValueOnce({ objects: firstPage })
      .mockResolvedValueOnce({
        objects: [
          {
            uuid: "uuid-last",
            properties: { chunk_id: "chunk-last", content_hash: "hash-last" },
          },
        ],
      });
    const index = await createWeaviateKnowledgeIndex(client);

    const result = await index.listBySource("source-a");

    expect(result).toHaveLength(KNOWLEDGE_INDEX_PAGE_SIZE + 1);
    expect(result[result.length - 1]).toEqual({
      chunkId: "chunk-last",
      contentHash: "hash-last",
    });
    expect(fetchObjectsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: lastUuid }),
    );
  });

  it("lists unique indexed source identifiers", async () => {
    fetchObjectsMock.mockResolvedValue({
      objects: [
        { properties: { source_id: "source-a" } },
        { properties: { source_id: "source-b" } },
        { properties: { source_id: "source-a" } },
      ],
    });
    const index = await createWeaviateKnowledgeIndex(client);

    await expect(index.listSourceIds()).resolves.toEqual([
      "source-a",
      "source-b",
    ]);
  });

  it("inserts chunks with the stable chunk ID as the object ID", async () => {
    const index = await createWeaviateKnowledgeIndex(client);

    await index.insert(chunk);

    expect(insertMock).toHaveBeenCalledWith({
      id: chunk.chunkId,
      properties: {
        chunk_id: chunk.chunkId,
        source_id: chunk.sourceId,
        source_url: chunk.sourceUrl,
        source_title: chunk.sourceTitle,
        retrieved_at: chunk.retrievedAt,
        content_hash: chunk.contentHash,
        section_title: chunk.sectionTitle,
        language: chunk.language,
        text: chunk.text,
        embedding_model: chunk.embeddingModel,
      },
    });
  });

  it("refuses to insert chunks with a different embedding model", async () => {
    const index = await createWeaviateKnowledgeIndex(client);

    await expect(
      index.insert({ ...chunk, embeddingModel: "different-model" }),
    ).rejects.toThrowError('expected "test-model"');
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("deletes a chunk by ID", async () => {
    const index = await createWeaviateKnowledgeIndex(client);

    await index.delete(chunk.chunkId);

    expect(deleteByIdMock).toHaveBeenCalledWith(chunk.chunkId);
  });

  it("deletes all chunks for a source and returns the count", async () => {
    deleteManyMock.mockResolvedValue({
      failed: 0,
      matches: 3,
      successful: 3,
    });
    const index = await createWeaviateKnowledgeIndex(client);

    await expect(index.deleteBySource("source-a")).resolves.toBe(3);
    expect(byPropertyMock).toHaveBeenCalledWith("source_id");
    expect(deleteManyMock).toHaveBeenCalledTimes(1);
  });

  it("fails when a source deletion is only partially successful", async () => {
    deleteManyMock.mockResolvedValue({
      failed: 1,
      matches: 3,
      successful: 2,
    });
    const index = await createWeaviateKnowledgeIndex(client);

    await expect(index.deleteBySource("source-a")).rejects.toThrowError(
      'Failed to delete 1 chunks for source "source-a".',
    );
  });

  it("verifies the stored vector dimension", async () => {
    fetchObjectsMock.mockResolvedValue({
      objects: [{ vectors: { default: [0.1, 0.2] } }],
    });
    const index = await createWeaviateKnowledgeIndex(client);

    await index.assertVectorDimension();

    expect(fetchObjectsMock).toHaveBeenCalledWith({
      limit: 1,
      includeVector: true,
    });
    expect(assertVectorDimensionsMock).toHaveBeenCalledWith([0.1, 0.2]);
  });

  it("fails vector verification when the collection is empty", async () => {
    fetchObjectsMock.mockResolvedValue({ objects: [] });
    const index = await createWeaviateKnowledgeIndex(client);

    await expect(index.assertVectorDimension()).rejects.toThrowError(
      "Knowledge collection is empty",
    );
  });
});
