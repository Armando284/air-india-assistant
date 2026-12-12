export type KnowledgeSection = {
  heading: string;
  body: string;
};

export type KnowledgeSource = {
  sourceId: string;
  url: string;
  title: string;
  language: string;
  retrievedAt: string;
  sections: readonly KnowledgeSection[];
};

export type KnowledgeChunk = {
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
};

export type ExistingChunk = {
  chunkId: string;
  contentHash: string;
};

export type KnowledgeIndex = {
  listBySource(sourceId: string): Promise<readonly ExistingChunk[]>;
  listSourceIds(): Promise<readonly string[]>;
  insert(chunk: KnowledgeChunk): Promise<void>;
  delete(chunkId: string): Promise<void>;
  deleteBySource(sourceId: string): Promise<number>;
  assertVectorDimension(): Promise<void>;
};

export type IngestionErrorScope = "source" | "chunk" | "index";

export type IngestionError = {
  sourceId: string;
  scope: IngestionErrorScope;
  chunkId?: string;
  message: string;
};

export type IngestionReport = {
  sourcesTotal: number;
  sourcesProcessed: number;
  sourcesFailed: number;
  chunksTotal: number;
  chunksInserted: number;
  chunksSkipped: number;
  chunksUpdated: number;
  chunksRemoved: number;
  errors: readonly IngestionError[];
};
