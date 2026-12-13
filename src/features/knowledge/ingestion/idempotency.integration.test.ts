import { describe, expect, it } from "vitest";

import { runIngestion } from "./run";
import type {
  KnowledgeChunk,
  KnowledgeIndex,
  KnowledgeSource,
} from "./types";

const source: KnowledgeSource = {
  sourceId: "source-a",
  url: "https://example.com/a",
  title: "Source A",
  language: "en",
  retrievedAt: "2026-12-12",
  sections: [{ heading: "Section", body: "First.\n\nSecond." }],
};

type TestIndex = KnowledgeIndex & {
  chunks: Map<string, KnowledgeChunk>;
  insertCalls: string[];
};

function createIndex(): TestIndex {
  const chunks = new Map<string, KnowledgeChunk>();
  const insertCalls: string[] = [];

  return {
    insertCalls,
    chunks,
    async listBySource(sourceId: string) {
      return [...chunks.values()]
        .filter((chunk) => chunk.sourceId === sourceId)
        .map((chunk) => ({
          chunkId: chunk.chunkId,
          contentHash: chunk.contentHash,
        }));
    },
    async listSourceIds() {
      return [...new Set([...chunks.values()].map((chunk) => chunk.sourceId))];
    },
    async insert(chunk: KnowledgeChunk) {
      chunks.set(chunk.chunkId, chunk);
      insertCalls.push(chunk.chunkId);
    },
    async delete(chunkId: string) {
      chunks.delete(chunkId);
    },
    async deleteBySource(sourceId: string) {
      const chunkIds = [...chunks.values()]
        .filter((chunk) => chunk.sourceId === sourceId)
        .map((chunk) => chunk.chunkId);

      for (const chunkId of chunkIds) {
        chunks.delete(chunkId);
      }

      return chunkIds.length;
    },
    async assertVectorDimension() {},
  };
}

describe("runIngestion idempotency", () => {
  it("re-run produces no duplicates or re-embeds", async () => {
    const index = createIndex();
    const options = { sources: [source], index, embeddingModel: "test-model" };

    const first = await runIngestion(options);
    expect(first.chunksInserted).toBeGreaterThan(0);
    expect(first.chunksSkipped).toBe(0);

    const insertCallsAfterFirst = index.insertCalls.length;

    const second = await runIngestion(options);

    expect(second.chunksInserted).toBe(0);
    expect(second.chunksSkipped).toBe(first.chunksTotal);
    expect(second.chunksUpdated).toBe(0);
    expect(second.chunksRemoved).toBe(0);
    expect(index.chunks.size).toBe(first.chunksTotal);
    expect(index.insertCalls.length).toBe(insertCallsAfterFirst);
  });
});
