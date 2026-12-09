# Open Questions

## OQ-001 — Concrete LLM and SDK versions

- **Question:** Which installed Groq model/API combination is compatible with the installed Vercel AI SDK versions?
- **Why it matters:** Tool calling, streaming, and response parsing differ across provider adapter versions.
- **Alternatives:** Groq adapter, OpenAI adapter, another verified free provider.
- **Evaluation criteria:** Package compatibility, free-tier availability, deterministic tests, and streaming support.
- **Deliverable:** Accepted decision with exact model, package versions, configuration, and a compatibility test.
- **Blocked work:** LLM provider integration, streaming, and orchestration integration.

## OQ-002 — Concrete embedding provider/model

- **Question:** Which embedding model provides a stable supported free or low-cost path and which vector dimension does it produce?
- **Why it matters:** Ingestion and retrieval must use the same model and collection dimension.
- **Alternatives:** Groq-compatible embeddings if available, OpenAI embeddings, another provider, or local embeddings.
- **Evaluation criteria:** Model availability, vector size, quota/cost, latency, deployment compatibility, and test result quality.
- **Deliverable:** TD-005 update, `.env.example`, collection configuration, and ingestion/retrieval implementation.
- **Blocked work:** Collection creation, ingestion, and semantic retrieval.

## OQ-003 — Relative-date timezone

- **Question:** What timezone policy should interpret "tomorrow" and "next Friday"?
- **Why it matters:** Relative dates can change across midnight and across deployment regions.
- **Alternatives:** Fixed demo timezone, request-supplied timezone, or server timezone.
- **Evaluation criteria:** Determinism, documented behavior, test coverage, and user clarity.
- **Deliverable:** Accepted timezone policy and date parser tests.
- **Blocked work:** Flight date parsing and follow-up date resolution.

## OQ-004 — Retrieval relevance threshold

- **Question:** Which top-K and score threshold provide useful grounded retrieval for the curated corpus?
- **Why it matters:** Too strict can force no-answer behavior; too loose can supply weak evidence.
- **Alternatives:** Configurable threshold by question class or a fixed conservative threshold.
- **Evaluation criteria:** Representative test-set relevance, faithfulness, and no-answer behavior.
- **Deliverable:** Documented defaults and fixture-based evaluation results.
- **Blocked work:** RAG integration final tuning, but not initial infrastructure.
