export type RetrievedChunk = {
  chunkId: string;
  sourceId: string;
  sourceUrl: string;
  sourceTitle: string;
  retrievedAt: string;
  contentHash: string;
  sectionTitle: string;
  language: string;
  text: string;
  embeddingModel: string;
  /**
   * Weaviate certainty for the query (cosine-similarity-derived, 0..1).
   * This is a ranking score, not a calibrated probability that the chunk
   * answers the question.
   */
  score: number;
};

export type RetrievalUnavailableReason =
  | "configuration"
  | "connection"
  | "timeout"
  | "invalid_response";

export type RetrievalResult =
  | { status: "ok"; chunks: readonly RetrievedChunk[] }
  | { status: "no_evidence" }
  | { status: "unavailable"; reason: RetrievalUnavailableReason };

export type RetrievalConfig = {
  topK: number;
  minScore: number;
  timeoutMs: number;
};

export const DEFAULT_RETRIEVAL_CONFIG: RetrievalConfig = {
  topK: 8,
  minScore: 0.68,
  timeoutMs: 8000,
};

export type KnowledgeRetriever = {
  retrieve(
    query: string,
    config?: Partial<RetrievalConfig>,
  ): Promise<RetrievalResult>;
};
