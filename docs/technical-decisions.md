# Technical Decisions

This is the decision log for the exercise. Update entries when implementation choices are finalized. A decision should record context, the choice, alternatives, and consequences—not merely list dependencies.

## Decision status legend

- **Proposed:** intended direction; verify before implementation.
- **Accepted:** implemented or explicitly confirmed.
- **Superseded:** replaced by a later decision.

---

## TD-001 — Next.js App Router and TypeScript

- **Status:** Proposed
- **Decision:** Use Next.js App Router with strict TypeScript.
- **Context:** The exercise requires a deployed web chat application with server-side LLM and retrieval integration.
- **Alternatives:** React + separate API, Vue, Python web framework.
- **Rationale:** One codebase can host the UI and server endpoints; TypeScript provides shared types and fits the developer's strongest stack.
- **Consequences:** Must respect server/client component boundaries and Vercel runtime limits.

## TD-002 — Vercel AI SDK for model integration

- **Status:** Proposed
- **Decision:** Use the Vercel AI SDK behind a small application-level adapter.
- **Context:** The app needs model responses, tool orchestration, and potentially streaming.
- **Alternatives:** Provider SDK directly; another orchestration framework.
- **Rationale:** Provides a consistent interface while keeping the application relatively small.
- **Consequences:** SDK API versions and provider compatibility must be checked against installed documentation. Do not couple domain logic to SDK-specific message types.

## TD-003 — Groq as initial LLM provider

- **Status:** Proposed
- **Decision:** Start with Groq if the available model and free-tier limits are sufficient at implementation time.
- **Context:** The exercise explicitly lists Groq and notes free provider options.
- **Alternatives:** OpenAI, Anthropic, Google, local model.
- **Rationale:** Low-cost path for a time-boxed exercise.
- **Consequences:** Free-tier quotas and model availability can change. Keep provider configuration isolated and document the exact model used. Never assume unlimited free access.

## TD-004 — Qdrant for vector retrieval

- **Status:** Proposed
- **Decision:** Use Qdrant Cloud for the knowledge index.
- **Context:** Expected requirement includes RAG; the developer has prior Qdrant experience.
- **Alternatives:** pgvector, Chroma, in-memory vector search.
- **Rationale:** Dedicated vector database with a straightforward API and prior operational familiarity.
- **Consequences:** Adds a network dependency and external service credentials. The collection's vector size and distance metric must match the selected embedding model.

## TD-005 — Embedding model is provider-agnostic until verified

- **Status:** Open
- **Decision:** Define an embedding adapter and select a concrete model only after checking current access, quota, dimensions, and deployment compatibility.
- **Context:** Embedding choice affects both ingestion and query retrieval; free-tier limits and availability may change.
- **Alternatives:** Provider-hosted embeddings, local embedding model.
- **Rationale:** Avoid locking the project to an unavailable or unexpectedly paid API.
- **Consequences:** Ingestion and retrieval must use the same model/version. Replacing the model requires re-embedding the corpus and likely recreating the collection.

## TD-006 — Deterministic mock flight data

- **Status:** Proposed
- **Decision:** Use a small version-controlled mock dataset for flight search.
- **Context:** The exercise explicitly states mock data is acceptable.
- **Alternatives:** Amadeus, AviationStack, other live APIs.
- **Rationale:** Predictable behavior, no API approval or quota dependency, easy automated testing.
- **Consequences:** Results must be labeled as demo/sample data. The app must not imply real-time availability or booking capability.

## TD-007 — Client-held conversation history

- **Status:** Proposed
- **Decision:** Keep conversation history in client session state and send bounded context to the server for each turn.
- **Context:** Multi-turn context is required, but accounts and durable storage are not.
- **Alternatives:** Database-backed conversation persistence; browser storage.
- **Rationale:** Meets the requirement with minimal infrastructure and avoids collecting user data.
- **Consequences:** History is not guaranteed to survive reloads or device changes. The server must validate and bound client-supplied history.

## TD-008 — Explicit routing before adding an agent framework

- **Status:** Proposed
- **Decision:** Use a small explicit orchestrator with policy retrieval and flight-search paths. Use model tool-calling only where it improves the implementation.
- **Context:** The exercise has a limited number of well-defined capabilities.
- **Alternatives:** LangChain, LangGraph, KaibanJS, multi-agent architecture.
- **Rationale:** Fewer moving parts, easier debugging, clearer technical explanation during review.
- **Consequences:** The orchestrator must remain modular and covered by tests; reconsider only if real complexity appears.

## TD-009 — Vitest for automated tests

- **Status:** Proposed
- **Decision:** Use Vitest for unit and focused integration tests.
- **Context:** Core logic includes schemas, routing, date parsing, retrieval behavior, and fixture search.
- **Alternatives:** Jest, Node test runner.
- **Rationale:** Fast TypeScript-friendly test workflow.
- **Consequences:** Configure the test environment explicitly for server modules and React components.

## TD-010 — No authentication or booking workflow

- **Status:** Accepted scope constraint
- **Decision:** Do not implement accounts, passenger identity, payment, ticket purchase, cancellation, or booking.
- **Context:** None is required by the exercise; they add security and integration scope.
- **Rationale:** Keep effort focused on the evaluated chat, LLM, RAG, flight-search, and documentation requirements.
- **Consequences:** The demo must clearly disclose its limitations.

---

## Implementation record

Replace **Proposed** with **Accepted** once the choice is implemented and verified. Add a new numbered decision instead of silently rewriting a decision when a meaningful trade-off changes.

| Decision | Final implementation / version | Status | Evidence |
|---|---|---|---|
| TD-001 | TBD | Proposed | `package.json`, app structure |
| TD-002 | TBD | Proposed | Chat API implementation |
| TD-003 | TBD | Proposed | Provider/model configuration |
| TD-004 | TBD | Proposed | Qdrant collection configuration |
| TD-005 | TBD | Open | Embedding adapter and ingestion |
| TD-006 | TBD | Proposed | Flight fixtures and tests |
| TD-007 | TBD | Proposed | Conversation state implementation |
| TD-008 | TBD | Proposed | Orchestrator implementation |
| TD-009 | TBD | Proposed | Test configuration |
| TD-010 | No auth / no booking | Accepted | Scope and UI disclosure |
