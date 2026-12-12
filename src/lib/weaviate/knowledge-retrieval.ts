import { normalizeText } from "@/features/knowledge/ingestion/normalize";

import {
  KNOWLEDGE_EMBEDDING_CONFIG,
  ensureKnowledgeCollection,
  type WeaviateClientInstance,
} from "./client";
import type { KnowledgeObjectProperties } from "./knowledge-index";
import {
  DEFAULT_RETRIEVAL_CONFIG,
  type KnowledgeRetriever,
  type RetrievedChunk,
  type RetrievalConfig,
  type RetrievalResult,
} from "@/features/knowledge/retrieval/types";

const RETURN_PROPERTIES = [
  "chunk_id",
  "source_id",
  "source_url",
  "source_title",
  "retrieved_at",
  "content_hash",
  "section_title",
  "language",
  "text",
  "embedding_model",
] as const;

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

function toChunk(
  properties: KnowledgeObjectProperties,
  score: number,
): RetrievedChunk {
  return {
    chunkId: properties.chunk_id,
    sourceId: properties.source_id,
    sourceUrl: properties.source_url,
    sourceTitle: properties.source_title,
    retrievedAt: properties.retrieved_at,
    contentHash: properties.content_hash,
    sectionTitle: properties.section_title,
    language: properties.language,
    text: properties.text,
    embeddingModel: properties.embedding_model,
    score,
  };
}

export async function createWeaviateKnowledgeRetriever(
  client: WeaviateClientInstance,
  options?: { name?: string },
): Promise<KnowledgeRetriever> {
  // Validates (or creates) the collection with the same text2vec-weaviate
  // configuration used by ingestion, so query vectorization can never drift
  // from indexing (RAG-002). Configuration failures reject here and are
  // mapped by the caller; per-query failures return an unavailable result.
  const { name } = await ensureKnowledgeCollection(client, options);
  const collection = client.collections.get<KnowledgeObjectProperties>(name);

  return {
    async retrieve(query, configOverride) {
      const config: RetrievalConfig = {
        ...DEFAULT_RETRIEVAL_CONFIG,
        ...configOverride,
      };
      const normalizedQuery = normalizeText(query);

      if (normalizedQuery.length === 0) {
        return { status: "no_evidence" };
      }

      let result;
      try {
        result = await collection.query.nearText(
          normalizedQuery,
          {
            limit: config.topK,
            certainty: config.minScore,
            returnProperties: [...RETURN_PROPERTIES],
            returnMetadata: ["certainty", "distance"],
          },
          { abortSignal: AbortSignal.timeout(config.timeoutMs) },
        );
      } catch (error) {
        if (isTimeoutError(error)) {
          return { status: "unavailable", reason: "timeout" };
        }
        return { status: "unavailable", reason: "connection" };
      }

      const chunks: RetrievedChunk[] = [];

      for (const object of result.objects) {
        const score = object.metadata?.certainty;

        if (typeof score !== "number" || score < config.minScore) {
          continue;
        }

        if (
          object.properties.embedding_model !==
          KNOWLEDGE_EMBEDDING_CONFIG.model
        ) {
          return { status: "unavailable", reason: "invalid_response" };
        }

        chunks.push(toChunk(object.properties, score));
      }

      if (chunks.length === 0) {
        return { status: "no_evidence" } satisfies RetrievalResult;
      }

      return { status: "ok", chunks } satisfies RetrievalResult;
    },
  };
}
