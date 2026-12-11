# 004 — Knowledge Ingestion

- **Status:** Proposed baseline
- **Requirement set:** INGEST-001 through INGEST-010
- **Priority:** Expected
- **Related:** 001, 005, 007

## 1. Purpose

Create a repeatable process to collect, normalize, chunk, embed, and index Air India policy / FAQ content for retrieval.

## 2. Scope

### In scope
- A small curated corpus of relevant airline policy and help content.
- Source metadata and provenance.
- Deterministic text normalization and chunking.
- Embedding generation through a documented provider.
- Upsert into a Weaviate collection.
- Re-runnable ingestion with stable identifiers.
- Basic ingestion reporting.

### Out of scope
- Crawling the entire Air India website.
- Bypassing access controls or anti-bot protections.
- Ingesting private passenger data.
- Continuous real-time synchronization.
- Treating search-engine snippets or unverified third-party pages as authoritative policy.

## 2.1 Mandatory requirements

- **INGEST-001:** Maintain a small curated corpus of approved public official policy/help sources.
- **INGEST-002:** Normalize text deterministically and preserve headings, lists, numbers, units, and qualifiers.
- **INGEST-003:** Assign stable chunk IDs derived from source identity and content.
- **INGEST-004:** Store source URL, title, retrieval date, content hash, language, section title, and embedding model metadata.
- **INGEST-005:** Use one explicitly configured vectorization strategy (Weaviate Embeddings model/config or explicit vectors) and compatible vector settings for ingestion and retrieval.
- **INGEST-006:** Fail visibly when credentials, source processing, embeddings, or dimensions are invalid.
- **INGEST-007:** Upsert idempotently and remove or version stale chunks when source content changes.
- **INGEST-008:** Report source, chunk, skipped, updated, removed, and error counts.
- **INGEST-009:** Keep ingestion separate from chat requests and server credentials server-only.
- **INGEST-010:** Document a reproducible ingestion command and embedding/quota assumptions.

## 3. Source selection

Start with a limited set of relevant official public sources, such as:
- Baggage policy.
- Help / FAQ pages.
- Check-in information.
- Other official travel-information pages directly relevant to likely user questions.

Record for every source:
- Canonical URL.
- Page title.
- Publisher / source name.
- Retrieval date.
- Content language.
- Optional publication / updated date if clearly available.
- Ingestion version or content hash.

Respect applicable website terms and robots directives. Prefer manual download or curated text when automated extraction is unreliable.

## 4. Processing pipeline

1. **Fetch / provide source:** retrieve approved public content or load a curated local source file.
2. **Extract:** convert the source into text while removing navigation, cookie banners, and unrelated boilerplate.
3. **Normalize:** normalize whitespace and preserve meaningful headings, lists, numbers, units, and qualifiers.
4. **Chunk:** split by semantic sections where possible; avoid separating a rule from its conditions.
5. **Annotate:** attach source metadata and stable chunk identifiers.
6. **Embed:** generate vectors using the configured embedding model.
7. **Upsert:** write objects/vectors to the configured Weaviate collection.
8. **Report:** output counts, skipped items, errors, source hashes, and completion status.

The ingestion process must fail visibly if vector dimensions/configuration do not match the Weaviate collection.

## 5. Chunk metadata

Each indexed chunk should include:
- `chunk_id`
- `source_id`
- `source_url`
- `source_title`
- `retrieved_at`
- `content_hash`
- `section_title` where available
- `language`
- `text`
- `embedding_model` / version identifier

Do not place secrets or personal data in object properties/metadata.

## 6. Idempotency and updates

- Stable identifiers must prevent duplicate objects on repeated ingestion.
- Re-ingesting unchanged content should not create duplicate chunks.
- Changed source content should replace or version the affected chunks.
- Removed or obsolete source content should not remain silently retrievable.
- Log the source and chunk counts for each run.

## 7. Operational constraints

- Keep the corpus small enough for the exercise and the selected free-tier services.
- Do not make ingestion part of every chat request.
- Run ingestion as a separate script / task.
- Document the embedding provider, model, vector size, and any cost or quota constraints.
- Keep ingestion credentials server-side.

## 8. Acceptance criteria

- [ ] At least a small curated set of official policy/help content is indexed.
- [ ] Every chunk retains source provenance.
- [ ] Re-running ingestion does not create duplicates.
- [ ] Embedding model and vector dimensions are explicitly configured and documented.
- [ ] Failures are reported and do not produce a false success summary.
- [ ] A developer can reproduce ingestion from documented instructions.

## 9. Verification

- Unit tests for normalization, chunking, metadata, and stable IDs.
- Test repeated ingestion for duplicate prevention.
- Test changed source content update behavior.
- Test missing configuration and embedding failure behavior.
- Manually inspect representative chunks for context preservation.
