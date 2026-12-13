# Testing Strategy

## Unit tests

Unit tests target the core business logic with deterministic, provider-mocked fixtures (no live LLM or vector data). They cover:

- Zod schemas: chat request/message schemas (`src/features/chat/types.ts`), flight search input schema (`src/features/flights/flight-search.ts`), and server environment schema (`src/lib/env.ts`).
- Environment parsing: missing, empty/whitespace, invalid URL, unknown-variable, and secret non-leakage cases.
- Airport resolution: IATA codes, city names, aliases, case/whitespace normalization, and unsupported inputs.
- Date parsing: demo timezone (Asia/Kolkata) date resolution, relative dates, weekdays, and calendar validation.
- Flight fixtures: dataset integrity, deterministic materialization, route/date filtering, sorting by departure time, and follow-up resolution.
- Chunk normalization and stable IDs: text normalization, SHA-256 chunk IDs, and stable UUID IDs.
- Conversation context truncation: history above the 50-message bound is truncated by dropping the oldest turns first, while `currentMessage` is always retained.
- Routing decisions: policy, flight search, follow-up, unsupported, and general intents.
- Error mapping: orchestrator, model, and route error kinds mapped to controlled categories and HTTP status codes.

## Integration tests

Integration tests exercise interactions between application services through their real boundaries with deterministic, provider-mocked fixtures (no live LLM or vector data). They cover:

- Chat API endpoint with mocked LLM provider (policy retrieval + grounded generation, provider failures).
- Flight search followed by a follow-up question.
- Policy retrieval + grounded generation.
- Provider failures (LLM unavailable, rate-limited).
- Weaviate failures and unavailability.
- Ingestion idempotency (re-run produces no duplicates).

## Component tests

Component tests render the chat UI in isolation (jsdom) with a mocked sendMessage. They cover:

- Composer behavior: Enter sends, Shift+Enter does not submit.
- Duplicate-submit prevention while a request is pending.
- Loading, error, and retry states (provider-unavailable and generic failure with retry).
- New-chat confirmation behavior (confirm before clearing; cancel restores).
- Safe message rendering: assistant Markdown (emphasis, lists, tables, links), no executable HTML, unsafe links inert, and plain-text user messages.
- Accessible labels and visible focus indicators for all controls.
- Homepage composition: chat plus exactly one demo disclosure, with no development panels and no provider health checks.

## End-to-end tests

End-to-end tests drive the critical user workflows through the chat API route with deterministic, provider-mocked fixtures (no live LLM or vector data). They cover:

- A policy question (with retrieved sources or honest no-answer guidance).
- A fixture flight search with clearly labeled mock results.
- A follow-up that resolves a structured result.
- An unsupported request handled within the assistant's scope.
- A provider-unavailable scenario that remains safe and understandable.

## Deterministic fixtures

Do not rely on live LLM output or live vector DB data for assertion-heavy tests. Use fixed fixture messages, known retrieval chunks, mocked provider responses, and version-controlled flight data.

## Manual evaluation

Before submission, evaluate a small representative question set for:
- Retrieval relevance
- Source citation correctness
- Policy qualifier preservation
- Flight parameter extraction
- Follow-up resolution
- Ambiguous and unsupported request handling

## Mandatory quality checks

```bash
corepack pnpm install
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
```

## Versioned evaluation dataset

The canonical evaluation dataset lives in `data/eval-dataset.json` and carries
a `version` field (date plus revision). `public/eval-dataset.json` is generated
from it with `scripts/generate-eval-dataset.ts` and must never be hand-edited;
`src/features/evaluation/dataset.test.ts` asserts the two files stay in sync.

The schema (`src/features/evaluation/dataset.schema.ts`) enforces per-category
expectation fields (source ids, required facts, expected flight numbers,
abstention behavior, HTTP status for malformed requests), so a broken case
fails `pnpm test`.
