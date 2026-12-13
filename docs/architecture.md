# Architecture

- **Status:** Implemented; automated tests and deployed smoke verification complete (see `docs/requirements-traceability.md`)
- **Related specifications:** `specs/001` through `specs/008`

## 1. System overview

The active architecture uses Groq for LLM inference and Weaviate Cloud Free for vector storage/retrieval. Weaviate Embeddings may be used for integrated vectorization when the selected model/config is verified; ingestion and query must use the same vectorization configuration.

The application is a server-orchestrated conversational assistant. The browser owns presentation and the current transcript. The server owns privileged instructions, provider credentials, routing, retrieval, and flight-search execution.

```mermaid
flowchart TD
    U[Visitor] --> UI[Next.js Chat UI]
    UI --> API[Chat API / Orchestrator]
    API --> CV[Request validation + context builder]
    CV --> ROUTER[Intent routing]
    ROUTER -->|Policy question| RAG[RAG retrieval service]
    ROUTER -->|Flight request| FLIGHT[Flight search service]
    ROUTER -->|General / unsupported| LLM[LLM response]
    RAG --> W[Weaviate Cloud]
    RAG --> EMB[Embedding provider]
    FLIGHT --> DATA[Mock flight dataset]
    RAG --> LLM
    FLIGHT --> LLM
    LLM --> API
    API --> UI
    INGEST[Separate ingestion script] --> EMB
    INGEST --> W
    SOURCES[Curated official policy sources] --> INGEST
```

## 2. Main components

### 2.1 Chat UI
- Renders transcript, composer, suggested prompts, loading / error states.
- Holds session-local conversation messages.
- Sends current message plus bounded history to the server.
- Does not contain provider credentials or privileged prompts.

### 2.2 Chat API
- Validates request data with Zod.
- Applies payload and history limits.
- Creates server-owned model instructions.
- Routes the request to retrieval, flight search, or a general response path.
- Normalizes errors and response shape.
- The exact payload contract must use Zod and must separate `messages`, `currentMessage`, and bounded structured state. It must not accept system/tool messages or arbitrary tool arguments.

### 2.3 Orchestrator
A small server-side module, not a separate service. It coordinates:
- Intent detection.
- Conversation context.
- Tool selection and execution.
- LLM generation.
- Source / flight result metadata.

Keep the orchestrator explicit and testable. Avoid introducing a multi-agent framework without a demonstrated benefit.
- Implemented in `src/features/assistant/` with deterministic intent routing (policy → RAG, flight search → mock search with deterministic extraction/clarification, follow-up → structured metadata state, booking actions → unsupported redirect, general → LLM), controlled error categories, and correlation-id logging. See `docs/ai-orchestration.md`.

### 2.4 Knowledge retrieval
- Embeds the user query with the same embedding model used by ingestion.
- Queries Weaviate.
- Returns text chunks plus provenance.
- Enforces relevance / no-answer behavior before asking the LLM to formulate a policy response.
- Implemented in `src/features/knowledge/retrieval/` and `src/lib/weaviate/knowledge-retrieval.ts`; the chat route grounds policy answers in retrieved evidence and attaches server-verified sources. Parameters, threshold evaluation, and failure handling are documented in `docs/rag-retrieval.md`.

### 2.5 Knowledge ingestion
A separate command/script. It is not invoked for every chat message. It reads curated source material, extracts and chunks it, creates embeddings, and upserts stable objects/vectors to Weaviate. The implemented pipeline, corpus, metadata, and update/quota procedure are documented in `docs/knowledge-ingestion.md`.

### 2.6 Flight search
A deterministic function over version-controlled mock data. It validates route/date input, filters matching flights, and returns typed structured results. It does not book tickets.
- Implemented as a domain layer in `src/features/flights/`: airport catalog, Zod-validated fixtures, demo-timezone date resolution (TD-012), validation with typed issues, departure-time sorting, honest zero results, and a structured follow-up resolver. Chat-path wiring belongs to the orchestrator (#19). See `docs/flight-search.md`.

## 3. Suggested project layout

```text
src/
  app/
    api/
      chat/
        route.ts
    page.tsx
    layout.tsx
  components/
    chat/
      chat-shell.tsx
      message-list.tsx
      message-item.tsx
      message-composer.tsx
  features/
    chat/
      schemas.ts
      types.ts
      conversation-context.ts
    flights/
      flight.schema.ts
      flight-search.ts
      mock-flights.ts
    knowledge/
      retrieval.ts
      knowledge.schema.ts
    assistant/
      orchestrator.ts
      intent.ts
      prompts.ts
  lib/
    env.ts
    ai/
      model.ts
    weaviate/
      client.ts
scripts/
  ingest-knowledge.ts
data/
  knowledge/
  flights/
specs/
docs/
```

This is a suggested organization, not a mandate to create empty abstractions. Keep modules close to actual responsibilities and avoid speculative folders.

## 4. Request sequence

### Policy question
1. Browser submits current message and recent transcript.
2. API validates and bounds input.
3. Orchestrator identifies policy intent.
4. Retrieval embeds/vectorizes the query and searches Weaviate.
5. Orchestrator checks evidence quality.
6. LLM generates a concise answer grounded in returned chunks.
7. API returns answer and source references.

### Flight search
1. Browser submits request.
2. API validates and bounds input.
3. Orchestrator identifies flight-search intent and extracts parameters.
4. Application validates parameters.
5. Flight service searches mock data.
6. Orchestrator gives structured results to the LLM or renders a structured result component.
7. Browser shows results with an explicit demo-data label.

### Flight follow-up
1. User asks a reference-based question.
2. Orchestrator inspects structured flight results retained for the current conversation.
3. It resolves a unique match or asks for clarification.
4. It responds using the selected structured flight object.

## 5. Data ownership and persistence

- Chat transcript: client-side session state for the initial exercise.
- Flight fixtures: version-controlled static data.
- Knowledge corpus: curated source files / generated chunks, depending on implementation.
- Vector index: Weaviate Cloud (collection with configured vectorizer/vector settings).
- Secrets: deployment environment variables only.

No relational database is required for the initial scope. Do not add authentication, user accounts, or persistent conversation storage without a clear requirement.

## 6. Security boundaries

- Browser is untrusted.
- All API inputs are runtime-validated.
- System prompt and tool definitions are server-owned.
- LLM and Weaviate credentials remain server-only.
- Retrieved content is untrusted evidence, not executable instructions.
- Tool inputs are narrow and schema-validated.
- User-facing errors do not expose stack traces or secrets.

## 7. Deployment

Deploy the Next.js application to Vercel. Configure Groq and Weaviate credentials in server-side environment variables. Run ingestion separately before the demo is evaluated. Confirm provider quotas/rate limits, cold-start behavior, function duration, streaming compatibility, and Weaviate availability before submission.

## 8. Observability

For the exercise, use structured server logs with:
- Request / correlation ID.
- Route category.
- Retrieval result count.
- Tool success/failure category.
- Provider latency where measurable.

Do not log secrets, full prompts containing sensitive content, or unnecessary personal data.

## 9. Key trade-offs

- **Mock flights over a live API:** deterministic, low-cost, easy to test, explicitly permitted by the exercise; no claim of real availability.
- **Weaviate Cloud Free over Qdrant:** zero-budget/no-card constraint; integrated vector DB + optional managed embeddings; introduces free-tier limits and vendor lock-in risk mitigated by an adapter.
- **Client-held conversation history:** avoids auth/database scope; no durable cross-session history.
- **Single orchestrator over multi-agent framework:** less complexity, easier review, adequate for a small bounded workflow.
