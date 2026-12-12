# Open Questions

## OQ-001 — Concrete Groq model and SDK compatibility

- **Status:** Resolved
- **Resolution:** Use `openai/gpt-oss-20b` with `ai@7.1.2` and `@ai-sdk/groq@4.0.92`.
- **Verified:** The live provider returned a successful `stop` completion through `generateText`, and the model is listed by the authenticated Groq models endpoint.

- **Question:** Which installed Groq model/API combination is compatible with the installed Vercel AI SDK versions and available on Groq's free tier?
- **Why it matters:** Tool calling, streaming, and response parsing differ across provider adapter versions; model availability/limits can change.
- **Alternatives:** Different Groq models supported by `@ai-sdk/groq`; only if Groq is unavailable, another verified no-card/no-cost provider.
- **Evaluation criteria:** Package compatibility, free-tier availability, rate limits, deterministic tests, and streaming support.
- **Deliverable:** Accepted decision with exact model, package versions, configuration, and a compatibility test.
- **Blocked work:** LLM provider integration, streaming, and orchestration integration.

## OQ-002 — Concrete Weaviate embedding/vectorizer configuration

- **Status:** Resolved
- **Resolution:** Use Weaviate Embeddings `text2vec-weaviate` with model `Snowflake/snowflake-arctic-embed-l-v2.0` (1024 dimensions, cosine distance) on the single Weaviate Cloud Free collection. Ingestion and `nearText` retrieval both use this collection-level vectorizer.
- **Verified:** On 2026-12-11 the free cluster exposed the `text2vec-weaviate` module; inserting sample policy text produced a 1024-dimension vector, and a `nearText` query returned the semantically matching chunk without a separate embedding key or paid embedding service. See TD-004 and TD-005 for operational limits and evidence.

- **Question:** Which Weaviate Embeddings model/configuration (text2vec-weaviate) is available on Weaviate Cloud Free for this project, and what vector dimensions/settings does it produce?
- **Why it matters:** Ingestion and retrieval must use the same vectorizer/model and compatible collection configuration.
- **Alternatives:** `Snowflake/snowflake-arctic-embed-l-v2.0`, `Snowflake/snowflake-arctic-embed-m-v1.5` (text2vec-weaviate), or a no-cost local/offline embedding fallback only if integrated embeddings are unavailable.
- **Evaluation criteria:** No-card free-tier availability, vector dimensions, rate limits, latency, deployment compatibility, and retrieval quality.
- **Deliverable:** TD-005 update, `.env.example` (if config vars needed), collection configuration, and ingestion/retrieval implementation.
- **Blocked work:** Collection creation, ingestion, and semantic retrieval.

## OQ-003 — Relative-date timezone

- **Status:** Resolved
- **Resolution:** Fixed demo timezone `Asia/Kolkata` (UTC+05:30, no DST) for all relative flight dates (TD-012). Supported expressions: `today`, `tomorrow`, `day after tomorrow`, and bare weekday names (next such weekday strictly after today). `next <weekday>` / `this <weekday>` are ambiguous and require clarification; dates are never silently substituted.
- **Verified:** Unit tests with injected clocks, including a near-midnight-UTC case proving the IST calendar date is used. See `docs/flight-search.md` §3.

- **Question:** What timezone policy should interpret "tomorrow" and "next Friday"?
- **Why it matters:** Relative dates can change across midnight and across deployment regions.
- **Alternatives:** Fixed demo timezone, request-supplied timezone, or server timezone.
- **Evaluation criteria:** Determinism, documented behavior, test coverage, and user clarity.
- **Deliverable:** Accepted timezone policy and date parser tests.
- **Blocked work:** Flight date parsing and follow-up date resolution.

## OQ-004 — Retrieval relevance threshold

- **Status:** Resolved
- **Resolution:** Defaults are top-K 8 and minimum certainty 0.68 (Weaviate cosine-derived score, not a calibrated probability), with an 8s timeout. Small follow-up questions are prefixed with the previous user message to preserve topic context.
- **Verified:** Live probe on 2026-12-12 against the 18-chunk corpus: answerable questions scored 0.708–0.864 at the top hit, while unsupported questions (refund 0.674, visa 0.636, hotel 0.613) fell below the threshold and receive the no-answer response. See `docs/rag-retrieval.md` §3 for the full evaluation table. Re-evaluate when the corpus or embedding model changes.

- **Question:** Which top-K and score threshold provide useful grounded retrieval for the curated corpus?
- **Why it matters:** Too strict can force no-answer behavior; too loose can supply weak evidence.
- **Alternatives:** Configurable threshold by question class or a fixed conservative threshold.
- **Evaluation criteria:** Representative test-set relevance, faithfulness, and no-answer behavior.
- **Deliverable:** Documented defaults and fixture-based evaluation results.
- **Blocked work:** RAG integration final tuning, but not initial infrastructure.
