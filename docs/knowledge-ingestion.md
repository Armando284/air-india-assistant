# Knowledge Ingestion

- **Status:** Implemented
- **Related specifications:** `specs/004-knowledge-ingestion.md` (INGEST-001 to INGEST-010), `specs/005-rag-retrieval.md`
- **Related code:** `src/features/knowledge/ingestion/`, `src/lib/weaviate/`, `scripts/ingest-knowledge.ts`

## 1. Purpose

The ingestion pipeline turns curated Air India policy documents into deterministic, provenance-tagged chunks and indexes them in Weaviate for grounded retrieval. It is a separate command, never part of the chat request path.

## 2. Curated corpus

Source files live in `data/knowledge/` as JSON. Each file declares a `sourceId`, official URL, title, language, retrieval date, and an ordered list of sections. Paragraphs within a section are joined with blank lines before chunking.

Initial corpus (retrieved 2026-12-12):

| `sourceId` | Official page |
| --- | --- |
| `air-india-checked-baggage-allowance` | https://www.airindia.com/in/en/travel-information/baggage-guidelines/checked-baggage-allowance.html |
| `air-india-cabin-baggage-allowance` | https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html |
| `air-india-web-check-in` | https://www.airindia.com/in/en/manage/web-checkin.html |

The JSON contains curated excerpts of the official pages, including the tables needed to answer common baggage and check-in questions. It is not a full-site mirror.

To update the corpus:

1. Edit the relevant file in `data/knowledge/`.
2. Update `retrievedAt` to the date the official page was checked.
3. Run `pnpm ingest` and review the report.
4. Commit the source change and the verification evidence together.

## 3. Command

```bash
pnpm ingest
```

The script loads environment variables from `.env` when the file exists (`--env-file-if-exists`); otherwise it uses the process environment. Required server-side variables:

- `WEAVIATE_URL`
- `WEAVIATE_API_KEY`
- `WEAVIATE_COLLECTION`
- `GROQ_API_KEY` — ingestion does not call Groq, but the shared server environment schema validated through `src/lib/env.ts` requires it, so a missing value fails the run visibly before any write.

If the collection does not exist, ingestion creates it with the verified `text2vec-weaviate` configuration (`Snowflake/snowflake-arctic-embed-l-v2.0`, 1024 dimensions, cosine distance, vectorizing only `text`). An existing collection is validated against the same configuration before any write.

The pipeline uses the server environment and Weaviate adapter directly, so it does not require the Next.js server to be running.

## 4. Pipeline

1. **Load and validate sources.** Zod validates the corpus. Duplicate `sourceId` values, invalid URLs, and invalid dates fail the run before writes.
2. **Normalize.** Unicode NFC, CRLF to LF, non-breaking spaces to spaces, trailing whitespace removed, long blank runs collapsed, and the document trimmed. Normalization is deterministic, so unchanged input produces unchanged text.
3. **Chunk.** Sections are split into blank-line blocks, packed greedily up to 1200 characters including the prepended section heading, and oversized lines are hard-split. The section heading is prepended to each chunk so every chunk is self-contained.
4. **Identify.** `contentHash` is the SHA-256 of the chunk text. `chunkId` is a stable UUID derived from `sourceId`, section heading, and chunk text. Identical chunks within one source are deduplicated.
5. **Reconcile.** For each source, existing chunks are listed from Weaviate (cursor-paginated, so the full collection is covered):
   - Missing chunk ID: insert and vectorize.
   - Same chunk ID and same hash: skip (no embedding request).
   - Same chunk ID with a different hash: delete and reinsert (defensive; content-derived IDs make changed text produce a new ID instead).
   - Existing chunk ID no longer produced: delete. Changed source text therefore inserts new chunks and removes the stale ones.
6. **Prune removed sources.** Chunks whose `source_id` is no longer present in `data/knowledge/` are deleted.
7. **Verify.** The pipeline checks that stored vectors are 1024-dimensional before reporting success.

## 5. Metadata

Every object stores the chunk text plus provenance:

| Property | Meaning |
| --- | --- |
| `chunk_id` | Stable content-derived identifier |
| `source_id` | Corpus source identifier |
| `source_url` | Official source URL |
| `source_title` | Human-readable source title |
| `retrieved_at` | Date the official source was checked (`YYYY-MM-DD`) |
| `content_hash` | SHA-256 of the normalized chunk text |
| `section_title` | Section heading used for chunking |
| `language` | Source language (`en`) |
| `text` | Normalized chunk text (the only vectorized property) |
| `embedding_model` | Model used for indexing, for traceability |

## 6. Idempotency and reporting

The command prints a report with source, chunk, insert, skip, update, and removal counts. It exits with code `1` when a source fails or the vector check fails.

- Re-running against an unchanged corpus performs no embeddings and reports all chunks as skipped.
- If any insert or delete fails for a source, stale removal for that source is skipped so the run cannot silently erase usable content.
- A second run immediately after a successful run is the expected verification for idempotency.

## 7. Quota assumptions

Weaviate Cloud Free currently allows:

- One collection.
- 100,000 objects.
- Up to 2,000 Weaviate Embeddings requests per day.

Each inserted or updated chunk consumes one embedding request; skipped chunks consume none. The initial corpus produces 18 chunks, well below both limits. Re-running without corpus changes consumes zero embedding requests. Keep updates batched and avoid deleting/recreating the collection to preserve the daily quota.

## 8. Limitations

- The corpus is a curated excerpt of official pages, not complete coverage of Air India policy.
- Policy changes require a manual corpus update and a new ingestion run; the pipeline does not crawl the website.
- Ingestion validates the configured vector dimensions, not retrieval relevance. Retrieval quality is covered by the RAG workflow.
- The command is an operator tool and is not exposed through the deployed application.
