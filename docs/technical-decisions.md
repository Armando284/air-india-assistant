# Technical Decisions

This is the decision log for the exercise. Update entries when implementation choices are finalized. A decision should record context, the choice, alternatives, and consequences—not merely list dependencies.

## Decision status legend

- **Proposed:** intended direction; verify before implementation.
- **Accepted:** implemented or explicitly confirmed.
- **Superseded:** replaced by a later decision.

---

## TD-001 — Next.js App Router and TypeScript

- **Status:** Accepted
- **Decision evidence:** Implemented as the project foundation in #1; the app uses the App Router under `src/app/` with strict TypeScript, and `pnpm lint`, `tsc --noEmit`, and `pnpm build` pass.
- **Decision:** Use Next.js App Router with strict TypeScript.
- **Context:** The exercise requires a deployed web chat application with server-side LLM and retrieval integration.
- **Alternatives:** React + separate API, Vue, Python web framework.
- **Rationale:** One codebase can host the UI and server endpoints; TypeScript provides shared types and fits the developer's strongest stack.
- **Consequences:** Must respect server/client component boundaries and Vercel runtime limits.

## TD-002 — Vercel AI SDK for model integration

- **Status:** Accepted
- **Decision evidence:** Verified on 2026-12-11 with `ai@7.1.2`, `@ai-sdk/groq@4.0.92`, and Node.js 22.22.0. A live `generateText` call using `groq("openai/gpt-oss-20b")` completed successfully with finish reason `stop`.
- **Decision:** Use the Vercel AI SDK behind a small application-level adapter.
- **Context:** The app needs model responses, tool orchestration, and potentially streaming.
- **Alternatives:** Provider SDK directly; another orchestration framework.
- **Rationale:** Provides a consistent interface while keeping the application relatively small.
- **Consequences:** SDK API versions and provider compatibility must be checked against installed documentation. Do not couple domain logic to SDK-specific message types.

## TD-003 — Groq as LLM provider

- **Status:** Accepted
- **Decision evidence:** The authenticated Groq models endpoint lists `openai/gpt-oss-20b`. A live chat completion returned `stop` with 76 input and 43 output tokens in the SDK test. The account response included 1000 request and 8000 token limits; no card/payment method was used.
- **Decision:** Use Groq for server-side LLM inference via Vercel AI SDK provider adapter.
- **Context:** The project must be zero-budget and must not require a credit card/payment method. Groq offers API access usable without adding paid dependencies in this project.
- **Alternatives:** OpenAI, Anthropic, Google, local model.
- **Rationale:** Satisfies no-budget/no-card constraint while fitting the existing Vercel AI SDK architecture.
- **Consequences:** Free-tier quotas/rate limits and model availability can change. Keep provider configuration isolated, select a currently supported Groq model at implementation time, and document exact model/limits. Never assume unlimited free access.

## TD-004 — Weaviate Cloud Free for vector retrieval

- **Status:** Accepted
- **Decision evidence:** Verified on 2026-12-11 against the provisioned free cluster (`us-east-1`) with `weaviate-client@3.15.4`. The cluster was reachable and ready, and Weaviate documents the free cluster as always free (no payment method). Weaviate docs (free-tier table dated September 2026) list the free cluster as always free with 1 collection, 100,000 objects, and up to 3 tenants. Free-cluster Weaviate Embeddings is limited to 2,000 requests/day.
- **Decision:** Use Weaviate Cloud Free for the knowledge index.
- **Context:** The project must be zero-budget and must not require a credit card/payment method. The previous Qdrant plan is replaced to align with this constraint and simplify vectorization.
- **Alternatives:** Qdrant Cloud, pgvector, Chroma, in-memory vector search.
- **Rationale:** Managed vector DB with a documented free tier and built-in Weaviate Embeddings option (no separate embedding provider key when using integrated vectorization). Keeps RAG deployable without paid infrastructure.
- **Consequences:** Adds a network dependency and external service credentials. The free plan allows exactly one collection, so provisioning and verification scripts must reuse the application collection or delete temporary probe collections; parallel collections are not available. Free-tier limits/quotas can change (confirm current values before the demo). Collection vectorizer/vector config must match ingestion and query. Keep Weaviate-specific code behind an adapter.

## TD-005 — Weaviate Embeddings (integrated) as default vectorization path

- **Status:** Accepted
- **Decision evidence:** Verified on 2026-12-11 with `weaviate-client@3.15.4` against the free cluster. The cluster exposed the `text2vec-weaviate` module. Model `Snowflake/snowflake-arctic-embed-l-v2.0` produced 1024-dimension vectors with cosine distance for sample policy text. A `nearText` query then returned the semantically matching cabin-baggage chunk via the same collection-level vectorizer. Observed default `indexConfig` was HFresh with 1-bit RQ quantization and replica factor 4; record or override these settings when the collection is created in #15. Free clusters allow up to 2,000 embedding requests/day.
- **Decision:** Use Weaviate Embeddings (`text2vec-weaviate`, model `Snowflake/snowflake-arctic-embed-l-v2.0`, 1024 dimensions, cosine distance) for ingestion and query vectorization.
- **Context:** The project cannot pay for external embedding APIs. Weaviate docs state Weaviate Embeddings is available for Weaviate Cloud users and can be tried for free on a free database; requests are authenticated through the Weaviate cluster connection.
- **Alternatives:** External embedding provider API, local embedding model, bring-your-own vectors.
- **Rationale:** Minimizes secrets/configuration and avoids a separate embedding bill/API key while keeping ingestion/retrieval configuration consistent.
- **Consequences:** The vectorizer/model is configured once on the collection; ingestion inserts text and retrieval uses `nearText`, so both paths share the same model and dimensions and neither supplies explicit vectors. Ingestion must batch inserts and skip unchanged chunks to stay within the free 2,000 requests/day allowance. If the model is unavailable or deprecated, select a verified replacement and recreate/re-ingest the collection before changing dimensions; never mix vector configs between ingestion and retrieval.

## TD-011 — Chat routing uses explicit orchestration before agent frameworks

- **Status:** Accepted
- **Decision:** Prefer deterministic intent classification and a small server-side orchestrator over tool-only or multi-agent behavior.
- **Context:** The exercise has a small set of capabilities and should remain easy to test and explain.
- **Alternatives:** Model-only tool calling; LangGraph or another agent framework.
- **Rationale:** Explicit routing makes policy, flight, follow-up, unsupported, and provider-failure paths observable.
- **Consequences:** The implementation must define and test routing fallbacks and may use provider tool calling for parameter extraction only. Implemented in #19 as deterministic routing (`src/features/assistant/intent.ts`) with no provider tool-calling at all: extraction is catalog-based and flight content is rendered deterministically, so the LLM only formulates general/policy answers. See `docs/ai-orchestration.md`.

## TD-012 — Single local timezone for relative dates

- **Status:** Accepted
- **Decision:** Use the fixed demo timezone `Asia/Kolkata` (UTC+05:30) to interpret relative flight dates. Supported expressions: `today`, `tomorrow`, `day after tomorrow`, and bare weekday names (next such weekday strictly after today). `next <weekday>` / `this <weekday>` are ambiguous and require clarification.
- **Context:** A request on a date near midnight must not produce different behavior in the UI and server.
- **Alternatives:** Fixed demo timezone; visitor timezone supplied in the request; server timezone.
- **Rationale:** Deterministic tests require an explicit date-at-request policy.
- **Consequences:** The accepted policy must be reflected in schemas, tests, and UI copy. Implemented in `src/features/flights/demo-dates.ts` (#18); see `docs/flight-search.md` §3.

## TD-013 — Structured state stays in the chat request

- **Status:** Accepted
- **Decision:** Send only validated bounded transcript and typed current flight-search state as client context.
- **Context:** The initial exercise does not require durable conversation storage.
- **Alternatives:** Server-side session state; database-backed conversations.
- **Rationale:** This matches the current scope and avoids unnecessary infrastructure.
- **Consequences:** State must be server-owned in meaning and validated in shape; reload persistence is not guaranteed. Implemented in #19: flight results ride in validated assistant-message `metadata` (max 20, Zod-checked server-side, assistant turns only trusted); see `docs/ai-orchestration.md` §5.

## TD-014 — Server chat API endpoint with an isolated LLM provider adapter

- **Status:** Accepted
- **Decision:** Implement `POST /api/chat` that validates the request with `chatRequestSchema`, truncates history to the most recent 50 messages, and delegates generation to a server-only provider adapter (`src/lib/ai/model.ts`) wrapping `@ai-sdk/groq` + `ai` `generateText` with model `openai/gpt-oss-20b`. The UI calls the endpoint through a small client connector component.
- **Context:** The chat shell needs a real assistant response while keeping credentials, the system prompt, and error handling server-side.
- **Alternatives:** A `"use server"` action calling the adapter directly (skips the documented HTTP boundary); provider SDK used inline in the route (couples the route to one provider).
- **Rationale:** An explicit adapter keeps the provider swappable and testable; a real HTTP endpoint is the boundary the later orchestrator (issue #19) will extend with RAG and flight routing.
- **Consequences:** Errors map to controlled categories (400/503/500) with a correlation id. Server configuration is validated before generation. The client connector now forwards the bounded multi-turn transcript, and the orchestrator (#19) extends the route with RAG and flight routing.

## TD-006 — Deterministic mock flight data

- **Status:** Accepted
- **Decision:** Use a small version-controlled mock dataset for flight search.
- **Context:** The exercise explicitly states mock data is acceptable.
- **Alternatives:** Amadeus, AviationStack, other live APIs.
- **Rationale:** Predictable behavior, no API approval or quota dependency, easy automated testing.
- **Consequences:** Results must be labeled as demo/sample data. The app must not imply real-time availability or booking capability. Implemented in `src/features/flights/mock-flights.ts` (#18) with day-offset templates materialized deterministically per request date; see `docs/flight-search.md` §4.

## TD-007 — Client-held conversation history

- **Status:** Accepted
- **Decision evidence:** Implemented in #27, #23, and #52: the client connector forwards the transcript to `POST /api/chat`, the server validates roles/shape, and history above 50 messages is truncated by dropping the oldest turns first (`src/app/api/chat/route.ts`, `src/features/chat/types.ts`), with unit and integration coverage.
- **Decision:** Keep conversation history in client session state and send bounded context to the server for each turn.
- **Context:** Multi-turn context is required, but accounts and durable storage are not.
- **Alternatives:** Database-backed conversation persistence; browser storage.
- **Rationale:** Meets the requirement with minimal infrastructure and avoids collecting user data.
- **Consequences:** History is not guaranteed to survive reloads or device changes (reload persistence is not advertised). The server validates and bounds client-supplied history.

## TD-008 — Explicit routing before adding an agent framework

- **Status:** Superseded by TD-011
- **Superseded by:** TD-011 records the accepted orchestration decision and its implementation.
- **Decision:** Use a small explicit orchestrator with policy retrieval and flight-search paths. Use model tool-calling only where it improves the implementation.
- **Context:** The exercise has a limited number of well-defined capabilities.
- **Alternatives:** LangChain, LangGraph, KaibanJS, multi-agent architecture.
- **Rationale:** Fewer moving parts, easier debugging, clearer technical explanation during review.
- **Consequences:** The orchestrator must remain modular and covered by tests; reconsider only if real complexity appears.

## TD-009 — Vitest for automated tests

- **Status:** Accepted
- **Decision evidence:** Unit, integration, component, and route-level tests are configured with Vitest and Testing Library and run via `pnpm test`; see `docs/testing-strategy.md`.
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

## TD-015 — Safe assistant Markdown rendering

- **Status:** Accepted
- **Decision evidence:** Implemented in #55 (`src/components/chat/chat-shell.tsx`); component tests cover emphasis, lists, tables, raw HTML, and unsafe links, and the production build was verified in the browser at 375 px, 768 px, and 1440 px.
- **Decision:** Render assistant messages with `react-markdown` and `remark-gfm`, an allowlist of Markdown elements, and an `http`/`https`-only URL transform. Raw HTML is never parsed as HTML; user messages remain plain text.
- **Context:** The model returns Markdown (including tables), and rendering it as raw text made answers hard to read. The renderer must not introduce an HTML injection path.
- **Alternatives:** Prompt the model to emit plain text only; write a custom Markdown renderer; use `dangerouslySetInnerHTML` with a sanitizer.
- **Rationale:** `react-markdown` produces React elements rather than HTML, supports GFM tables, and allows explicit element and URL restrictions. Prompt-only constraints are not reliably enforceable.
- **Consequences:** Adds `react-markdown` and `remark-gfm` (93 transitive packages) to the client bundle. Wide tables scroll inside the message bubble instead of the page. Reassess the dependency if rendering needs grow beyond text/Markdown.

---

## Implementation record

Replace **Proposed** with **Accepted** once the choice is implemented and verified. Add a new numbered decision instead of silently rewriting a decision when a meaningful trade-off changes.

| Decision | Final implementation / version | Status | Evidence |
|---|---|---|---|
| TD-001 | Next.js App Router + strict TypeScript | Accepted | `package.json`, `src/app/`, `tsc --noEmit`, and `pnpm build` |
| TD-002 | `ai@7.1.2` + `@ai-sdk/groq@4.0.92` | Accepted | Live `generateText` compatibility test |
| TD-003 | Groq via `@ai-sdk/groq@4.0.92`, model `openai/gpt-oss-20b` | Accepted | Authenticated models/completion test |
| TD-004 | Weaviate Cloud Free (`us-east-1`, 1 collection, 100k objects) | Accepted | Live cluster probe + Weaviate free-tier docs |
| TD-005 | `text2vec-weaviate`, `Snowflake/snowflake-arctic-embed-l-v2.0`, 1024 dims, cosine | Accepted | Live sample embed (1024 dims) + `nearText` parity probe |
| TD-006 | Mock fixtures in `src/features/flights/mock-flights.ts` (25 templates, 9 routes) | Accepted | Flight search unit tests (#18) |
| TD-007 | Bounded client-held transcript; server truncates history above 50 messages (oldest first) | Accepted | `src/app/api/chat/route.ts`, `src/features/chat/types.ts`, route tests (#20, #23, #27, #52) |
| TD-008 | Superseded by TD-011 | Superseded | TD-011 implementation record |
| TD-009 | Vitest + Testing Library | Accepted | Test configuration and `docs/testing-strategy.md` |
| TD-010 | No auth / no booking | Accepted | Scope and UI disclosure |
| TD-011 | Deterministic server-side orchestrator (no agent framework) | Accepted | `src/features/assistant/intent.ts`, `docs/ai-orchestration.md`, orchestrator tests (#19) |
| TD-012 | Fixed `Asia/Kolkata` relative-date policy | Accepted | `src/features/flights/demo-dates.ts`, date tests (#18) |
| TD-013 | Bounded transcript + typed flight state in the chat request | Accepted | `src/features/assistant/orchestrator.ts`, `docs/ai-orchestration.md` §5 (#19) |
| TD-014 | `POST /api/chat` + `src/lib/ai/model.ts` (Groq `openai/gpt-oss-20b`) | Accepted | Route/adapter unit tests, production build, `/api/chat` registered as dynamic |
| TD-015 | `react-markdown` + `remark-gfm` with element allowlist and http(s)-only URLs | Accepted | `chat-shell` component tests; browser check at 375/768/1440 px (#55) |
