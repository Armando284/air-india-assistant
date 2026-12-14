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

## Retrieval scoring

The retrieval scorer (`src/features/evaluation/retrieval-scorer.ts`) scores
retrieval against expected source documents using source-id match as the
metric. It runs in two modes:

- Deterministic unit mode: a fake retriever returns known chunks and the
  scorer checks that the chunks passed to grounding include the expected
  `sourceId` values and exclude unrelated ones.
- HTTP mode: the chat response `sources` URLs are compared with the official
  URLs of the expected source ids.

It also records infrastructure failures (`retrieval_unavailable` timeouts /
configuration errors) separately from wrong-source quality failures, and flags
abstention cases that incorrectly return sources. Similarity scores are not
used as a quality gate — they are ranking scores, not calibrated probabilities
(see `docs/rag-retrieval.md` §3). The scorer is pure (no network, LLM, or
Weaviate calls), so `pnpm test` stays deterministic.

Tests cover hit, miss, unexpected source, abstention-with-sources, and
unavailable retrieval, plus one HTTP-level fixture test with a mocked chat
response body that includes `sources`.

## Answer-quality review rubric

Deterministic substring and structured-field checks cannot judge whether a
policy paraphrase preserved a qualifier (cabin, route, or fare brand). The
review rubric (`src/features/evaluation/review-rubric.ts`) documents a manual
review method with three ratings — correct, incomplete, incorrect — applied
only to policy answers:

- **correct**: answer fully and accurately addresses the question, preserves
  every qualifier (cabin class, route, fare brand, dates, units), contains no
  unsupported details, and agrees with cited sources.
- **incomplete**: answer partially addresses the question but omits qualifiers
  or expected details, is vague, or is missing expected source citations;
  contains no incorrect claims.
- **incorrect**: answer contains wrong facts, unsupported details, or
  contradicts cited sources; invents policy information not stated in the
  evidence.

Review results are stored as an optional artifact
(`output/eval-review.json`) that the dashboard can display when present and
must omit when absent.

### Model-assisted judge limitations

The optional model-assisted judge (`src/features/evaluation/judge.ts`) is a
separate module from `generateAssistantResponse` in `src/lib/ai/model.ts`:

- Off unless an explicit `enabled` flag is true.
- Pinned to `JUDGE_MODEL` ("openai/gpt-oss-20b") and `JUDGE_TEMPERATURE`
  (0.2), recorded in the report only when the judge actually ran.
- Labeled `modelAssisted` in the UI and report; results are advisory, not
  ground truth.
- Unable to flip a deterministic fail into a pass — deterministic checks are
  the gate for pass/fail.
- Skips cleanly when no GROQ_API_KEY is configured; uses the existing Groq
  integration (no paid judge API).
- The default `pnpm test` path stays deterministic and never calls the model
  client; quality is recorded as "not-reviewed" rather than inventing a score.

## Evaluation runner states

The eval runner (`src/app/eval/page.tsx`) cycles through four states:

- **idle**: Ready to start a run. The "Run evaluation" button is enabled.
- **running**: A run is in progress. The button changes to "Cancel" and a
  second click is ignored. A live "Running" panel shows the active case one at
  a time — category, case id, query, expected outcome, and `Case n of total` —
  so the operator can see which test is executing before its result arrives.
- **cancelled**: The run was cancelled by the operator. Completed case results
  remain on screen; later cases are not executed. The button returns to
  "Run evaluation".
- **dataset_error**: The dataset failed to load or failed schema validation.
  A visible error message is shown and the button returns to "Run evaluation".

Per-case outcomes are one of: PASS (all deterministic checks held), FAIL (a
deterministic check failed), INFRASTRUCTURE (network/5xx/provider failure —
not a wrong answer), or CANCELLED (run was aborted before the case completed).
PASS/FAIL is driven by the deterministic scorer, not by the HTTP `ok` field.

Each case is posted to `/api/chat` with its prior turns as `messages` and the
last turn as `currentMessage`, preserving assistant metadata so follow-ups can
resolve earlier structured results. The runner passes the API's `sources` and
`flightResults` through the same Zod schemas the chat client uses before
scoring, so flight-accuracy checks evaluate real returned flights rather than
an empty list.

