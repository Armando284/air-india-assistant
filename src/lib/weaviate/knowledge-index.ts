import type {
  KnowledgeChunk,
  KnowledgeIndex,
} from "@/features/knowledge/ingestion/types";

import {
  KNOWLEDGE_EMBEDDING_CONFIG,
  assertVectorDimensions,
  ensureKnowledgeCollection,
  type WeaviateClientInstance,
} from "./client";

export type KnowledgeObjectProperties = {
  chunk_id: string;
  source_id: string;
  source_url: string;
  source_title: string;
  retrieved_at: string;
  content_hash: string;
  section_title: string;
  language: string;
  text: string;
  embedding_model: string;
};

function toProperties(chunk: KnowledgeChunk): KnowledgeObjectProperties {
  return {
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
  };
}

export const KNOWLEDGE_INDEX_PAGE_SIZE = 1000;

async function fetchAllPages<T extends { uuid: string }>(
  fetchPage: (after?: string) => Promise<readonly T[]>,
): Promise<T[]> {
  const all: T[] = [];
  let after: string | undefined;

  for (;;) {
    const page = await fetchPage(after);
    all.push(...page);

    if (page.length < KNOWLEDGE_INDEX_PAGE_SIZE) {
      return all;
    }

    const last = page[page.length - 1];
    if (!last?.uuid) {
      throw new Error(
        "Weaviate returned a full page without a UUID cursor; cannot continue listing chunks.",
      );
    }

    after = last.uuid;
  }
}

export async function createWeaviateKnowledgeIndex(
  client: WeaviateClientInstance,
  options?: { name?: string },
): Promise<KnowledgeIndex> {
  const { name } = await ensureKnowledgeCollection(client, options);
  const collection = client.collections.get<KnowledgeObjectProperties>(name);

  return {
    async listBySource(sourceId) {
      const objects = await fetchAllPages(async (after) => {
        const result = await collection.query.fetchObjects({
          filters: collection.filter.byProperty("source_id").equal(sourceId),
          limit: KNOWLEDGE_INDEX_PAGE_SIZE,
          ...(after ? { after } : {}),
          returnProperties: ["chunk_id", "content_hash"],
        });
        return result.objects;
      });

      return objects.map((object) => ({
        chunkId: object.properties.chunk_id,
        contentHash: object.properties.content_hash,
      }));
    },

    async listSourceIds() {
      const objects = await fetchAllPages(async (after) => {
        const result = await collection.query.fetchObjects({
          limit: KNOWLEDGE_INDEX_PAGE_SIZE,
          ...(after ? { after } : {}),
          returnProperties: ["source_id"],
        });
        return result.objects;
      });

      return [
        ...new Set(objects.map((object) => object.properties.source_id)),
      ];
    },

    async insert(chunk) {
      if (chunk.embeddingModel !== KNOWLEDGE_EMBEDDING_CONFIG.model) {
        throw new Error(
          `Refusing to insert a chunk vectorized with "${chunk.embeddingModel}", expected "${KNOWLEDGE_EMBEDDING_CONFIG.model}".`,
        );
      }

      await collection.data.insert({
        id: chunk.chunkId,
        properties: toProperties(chunk),
      });
    },

    async delete(chunkId) {
      await collection.data.deleteById(chunkId);
    },

    async deleteBySource(sourceId) {
      const result = await collection.data.deleteMany(
        collection.filter.byProperty("source_id").equal(sourceId),
      );

      if (result.failed > 0) {
        throw new Error(
          `Failed to delete ${result.failed} chunks for source "${sourceId}".`,
        );
      }

      return result.successful;
    },

    async assertVectorDimension() {
      const result = await collection.query.fetchObjects({
        limit: 1,
        includeVector: true,
      });
      const object = result.objects[0];

      if (!object) {
        throw new Error("Knowledge collection is empty; no vector to verify.");
      }

      assertVectorDimensions(object.vectors.default);
    },
  };
}
