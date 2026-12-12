import { chunkSource } from "./chunk";
import type {
  ExistingChunk,
  IngestionError,
  IngestionErrorScope,
  IngestionReport,
  KnowledgeIndex,
  KnowledgeSource,
} from "./types";

export type RunIngestionOptions = {
  sources: readonly KnowledgeSource[];
  index: KnowledgeIndex;
  embeddingModel: string;
};

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Unknown error.";
}

function toIngestionError(
  sourceId: string,
  scope: IngestionErrorScope,
  error: unknown,
  chunkId?: string,
): IngestionError {
  return {
    sourceId,
    scope,
    ...(chunkId ? { chunkId } : {}),
    message: describeError(error),
  };
}

export async function runIngestion(
  options: RunIngestionOptions,
): Promise<IngestionReport> {
  const { sources, index, embeddingModel } = options;
  const errors: IngestionError[] = [];

  let sourcesProcessed = 0;
  let sourcesFailed = 0;
  let chunksTotal = 0;
  let chunksInserted = 0;
  let chunksSkipped = 0;
  let chunksUpdated = 0;
  let chunksRemoved = 0;

  for (const source of sources) {
    const chunks = chunkSource(source, { embeddingModel });
    chunksTotal += chunks.length;

    let existing: readonly ExistingChunk[];
    try {
      existing = await index.listBySource(source.sourceId);
    } catch (error) {
      errors.push(toIngestionError(source.sourceId, "source", error));
      sourcesFailed += 1;
      continue;
    }

    const existingById = new Map(
      existing.map((chunk) => [chunk.chunkId, chunk]),
    );
    const currentIds = new Set(chunks.map((chunk) => chunk.chunkId));
    let sourceFailed = false;

    for (const chunk of chunks) {
      const previous = existingById.get(chunk.chunkId);

      try {
        if (!previous) {
          await index.insert(chunk);
          chunksInserted += 1;
        } else if (previous.contentHash === chunk.contentHash) {
          chunksSkipped += 1;
        } else {
          await index.delete(chunk.chunkId);
          await index.insert(chunk);
          chunksUpdated += 1;
        }
      } catch (error) {
        sourceFailed = true;
        errors.push(
          toIngestionError(source.sourceId, "chunk", error, chunk.chunkId),
        );
      }
    }

    if (!sourceFailed) {
      for (const previous of existing) {
        if (currentIds.has(previous.chunkId)) {
          continue;
        }

        try {
          await index.delete(previous.chunkId);
          chunksRemoved += 1;
        } catch (error) {
          sourceFailed = true;
          errors.push(
            toIngestionError(
              source.sourceId,
              "chunk",
              error,
              previous.chunkId,
            ),
          );
        }
      }
    }

    if (sourceFailed) {
      sourcesFailed += 1;
    } else {
      sourcesProcessed += 1;
    }
  }

  try {
    const indexedSourceIds = await index.listSourceIds();
    const knownSourceIds = new Set(sources.map((source) => source.sourceId));

    for (const sourceId of indexedSourceIds) {
      if (knownSourceIds.has(sourceId)) {
        continue;
      }

      try {
        chunksRemoved += await index.deleteBySource(sourceId);
      } catch (error) {
        errors.push(toIngestionError(sourceId, "source", error));
      }
    }
  } catch (error) {
    errors.push(toIngestionError("all", "index", error));
  }

  try {
    await index.assertVectorDimension();
  } catch (error) {
    errors.push(toIngestionError("all", "index", error));
  }

  return {
    sourcesTotal: sources.length,
    sourcesProcessed,
    sourcesFailed,
    chunksTotal,
    chunksInserted,
    chunksSkipped,
    chunksUpdated,
    chunksRemoved,
    errors,
  };
}
