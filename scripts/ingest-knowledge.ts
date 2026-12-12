import { loadKnowledgeSources } from "@/features/knowledge/ingestion/sources";
import { runIngestion } from "@/features/knowledge/ingestion/run";
import type { IngestionReport } from "@/features/knowledge/ingestion/types";
import {
  KNOWLEDGE_EMBEDDING_CONFIG,
  withWeaviateClient,
} from "@/lib/weaviate/client";
import { createWeaviateKnowledgeIndex } from "@/lib/weaviate/knowledge-index";

function printReport(report: IngestionReport): void {
  console.log(
    `Sources: ${report.sourcesTotal} total, ${report.sourcesProcessed} processed, ${report.sourcesFailed} failed`,
  );
  console.log(
    `Chunks: ${report.chunksTotal} total, ${report.chunksInserted} inserted, ${report.chunksSkipped} skipped, ${report.chunksUpdated} updated, ${report.chunksRemoved} removed`,
  );

  if (report.errors.length === 0) {
    console.log("Vector dimensions verified.");
    console.log("Ingestion completed successfully.");
    return;
  }

  console.error(`Errors (${report.errors.length}):`);

  for (const error of report.errors) {
    const location = error.chunkId
      ? `${error.sourceId} (${error.chunkId})`
      : error.sourceId;
    console.error(`- [${error.scope}] ${location}: ${error.message}`);
  }

  console.error("Ingestion completed with errors.");
}

async function main(): Promise<void> {
  const sources = await loadKnowledgeSources();

  console.log(
    `Embedding model: ${KNOWLEDGE_EMBEDDING_CONFIG.model} (${KNOWLEDGE_EMBEDDING_CONFIG.dimensions} dimensions)`,
  );

  const report = await withWeaviateClient(async (client) => {
    const index = await createWeaviateKnowledgeIndex(client);
    return runIngestion({
      sources,
      index,
      embeddingModel: KNOWLEDGE_EMBEDDING_CONFIG.model,
    });
  });

  printReport(report);

  if (report.errors.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error.";
  console.error(`Ingestion failed: ${message}`);
  process.exitCode = 1;
});
