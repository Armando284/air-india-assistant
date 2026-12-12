import { describe, expect, it } from "vitest";

import { chunkSource } from "./chunk";
import { runIngestion } from "./run";
import type {
  ExistingChunk,
  KnowledgeChunk,
  KnowledgeIndex,
  KnowledgeSource,
} from "./types";

const embeddingModel = "test-embedding-model";

class InMemoryIndex implements KnowledgeIndex {
  readonly chunks = new Map<string, KnowledgeChunk>();
  readonly insertCalls: string[] = [];
  readonly deleteCalls: string[] = [];
  insertFailure: ((chunk: KnowledgeChunk) => boolean) | null = null;
  deleteFailure: ((chunkId: string) => boolean) | null = null;
  listBySourceError: Error | null = null;
  listSourceIdsError: Error | null = null;
  vectorError: Error | null = null;

  async listBySource(sourceId: string): Promise<readonly ExistingChunk[]> {
    if (this.listBySourceError) {
      throw this.listBySourceError;
    }

    return [...this.chunks.values()]
      .filter((chunk) => chunk.sourceId === sourceId)
      .map((chunk) => ({
        chunkId: chunk.chunkId,
        contentHash: chunk.contentHash,
      }));
  }

  async listSourceIds(): Promise<readonly string[]> {
    if (this.listSourceIdsError) {
      throw this.listSourceIdsError;
    }

    return [
      ...new Set([...this.chunks.values()].map((chunk) => chunk.sourceId)),
    ];
  }

  async insert(chunk: KnowledgeChunk): Promise<void> {
    if (this.insertFailure?.(chunk)) {
      throw new Error(`vectorization failed for ${chunk.chunkId}`);
    }

    this.chunks.set(chunk.chunkId, chunk);
    this.insertCalls.push(chunk.chunkId);
  }

  async delete(chunkId: string): Promise<void> {
    if (this.deleteFailure?.(chunkId)) {
      throw new Error(`delete failed for ${chunkId}`);
    }

    this.chunks.delete(chunkId);
    this.deleteCalls.push(chunkId);
  }

  async deleteBySource(sourceId: string): Promise<number> {
    const chunkIds = [...this.chunks.values()]
      .filter((chunk) => chunk.sourceId === sourceId)
      .map((chunk) => chunk.chunkId);

    for (const chunkId of chunkIds) {
      await this.delete(chunkId);
    }

    return chunkIds.length;
  }

  async assertVectorDimension(): Promise<void> {
    if (this.vectorError) {
      throw this.vectorError;
    }
  }
}

const sourceA: KnowledgeSource = {
  sourceId: "source-a",
  url: "https://example.com/a",
  title: "Source A",
  language: "en",
  retrievedAt: "2026-12-12",
  sections: [{ heading: "Section", body: "First.\n\nSecond." }],
};

const sourceB: KnowledgeSource = {
  ...sourceA,
  sourceId: "source-b",
  title: "Source B",
  sections: [{ heading: "Section", body: "Third." }],
};

function chunkCount(source: KnowledgeSource): number {
  return chunkSource(source, { embeddingModel }).length;
}

describe("runIngestion", () => {
  it("inserts every chunk on the first run and reports counts", async () => {
    const index = new InMemoryIndex();
    const report = await runIngestion({
      sources: [sourceA, sourceB],
      index,
      embeddingModel,
    });
    const expected = chunkCount(sourceA) + chunkCount(sourceB);

    expect(report.sourcesTotal).toBe(2);
    expect(report.sourcesProcessed).toBe(2);
    expect(report.sourcesFailed).toBe(0);
    expect(report.chunksTotal).toBe(expected);
    expect(report.chunksInserted).toBe(expected);
    expect(report.chunksSkipped).toBe(0);
    expect(report.chunksUpdated).toBe(0);
    expect(report.chunksRemoved).toBe(0);
    expect(report.errors).toEqual([]);
    expect(index.chunks.size).toBe(expected);
  });

  it("does not create duplicates or re-embed on repeated runs", async () => {
    const index = new InMemoryIndex();
    const first = await runIngestion({
      sources: [sourceA, sourceB],
      index,
      embeddingModel,
    });
    const insertsAfterFirst = index.insertCalls.length;

    const second = await runIngestion({
      sources: [sourceA, sourceB],
      index,
      embeddingModel,
    });

    expect(second.chunksInserted).toBe(0);
    expect(second.chunksRemoved).toBe(0);
    expect(second.chunksSkipped).toBe(first.chunksTotal);
    expect(index.chunks.size).toBe(first.chunksTotal);
    expect(index.insertCalls.length).toBe(insertsAfterFirst);
  });

  it("replaces stale chunks when source content changes", async () => {
    const index = new InMemoryIndex();
    await runIngestion({ sources: [sourceA], index, embeddingModel });
    const previousIds = new Set(index.chunks.keys());

    const changedSource: KnowledgeSource = {
      ...sourceA,
      sections: [{ heading: "Section", body: "First changed.\n\nSecond." }],
    };
    const report = await runIngestion({
      sources: [changedSource],
      index,
      embeddingModel,
    });
    const currentIds = new Set(index.chunks.keys());

    expect(report.chunksInserted).toBeGreaterThanOrEqual(1);
    expect(report.chunksRemoved).toBeGreaterThanOrEqual(1);
    expect(report.errors).toEqual([]);

    for (const id of previousIds) {
      expect(currentIds.has(id)).toBe(false);
    }

    for (const id of currentIds) {
      expect(previousIds.has(id)).toBe(false);
    }
  });

  it("removes chunks for sources no longer in the corpus", async () => {
    const index = new InMemoryIndex();
    await runIngestion({
      sources: [sourceA, sourceB],
      index,
      embeddingModel,
    });

    const report = await runIngestion({
      sources: [sourceA],
      index,
      embeddingModel,
    });

    expect(report.sourcesTotal).toBe(1);
    expect(report.chunksRemoved).toBe(chunkCount(sourceB));
    expect(
      [...index.chunks.values()].some((chunk) => chunk.sourceId === "source-b"),
    ).toBe(false);
  });

  it("reports vectorization failures without a false success", async () => {
    const index = new InMemoryIndex();
    const [firstChunk] = chunkSource(sourceA, { embeddingModel });
    index.insertFailure = (chunk) => chunk.chunkId === firstChunk.chunkId;

    const report = await runIngestion({
      sources: [sourceA],
      index,
      embeddingModel,
    });

    expect(report.chunksInserted).toBe(0);
    expect(report.chunksSkipped).toBe(0);
    expect(report.chunksRemoved).toBe(0);
    expect(report.sourcesProcessed).toBe(0);
    expect(report.sourcesFailed).toBe(1);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0]).toMatchObject({
      sourceId: "source-a",
      scope: "chunk",
      chunkId: firstChunk.chunkId,
    });
    expect(index.chunks.size).toBe(0);
  });

  it("reports vector dimension failures from the index", async () => {
    const index = new InMemoryIndex();
    index.vectorError = new Error(
      "Embedding dimension mismatch: expected 1024, received 3.",
    );

    const report = await runIngestion({
      sources: [sourceA],
      index,
      embeddingModel,
    });

    expect(report.sourcesProcessed).toBe(1);
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0]).toMatchObject({
      sourceId: "all",
      scope: "index",
      message:
        "Embedding dimension mismatch: expected 1024, received 3.",
    });
  });

  it("reports source listing failures and continues other sources", async () => {
    const index = new InMemoryIndex();
    index.listBySourceError = new Error("listing failed");

    const report = await runIngestion({
      sources: [sourceA],
      index,
      embeddingModel,
    });

    expect(report.sourcesProcessed).toBe(0);
    expect(report.sourcesFailed).toBe(1);
    expect(report.errors[0]).toMatchObject({
      sourceId: "source-a",
      scope: "source",
      message: "listing failed",
    });
  });
});
