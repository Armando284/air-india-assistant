# AI Orchestration

- **Status:** Implemented
- **Related specifications:** `specs/007-ai-orchestration.md` (ORCHESTRATION-001 to ORCHESTRATION-010)
- **Implementation:** `src/features/assistant/orchestrator.ts`, `intent.ts`, `prompts.ts`; thin route in `src/app/api/chat/route.ts`

## 1. Routing choice (TD-011)

Explicit deterministic routing with LLM generation only after routing is decided — no provider tool-calling and no agent framework. Intent classification and flight-parameter extraction are pure, deterministic functions over the validated transcript and the airport catalog, so routing is fully unit-testable without provider calls or quota. The LLM is used only to formulate general and policy answers; flight results and follow-up details are rendered deterministically from structured data so numbers can never be paraphrased incorrectly.

SDK compatibility (OQ-001): generation uses `generateText` from `ai@7.1.2` with `@ai-sdk/groq@4.0.92` (model `openai/gpt-oss-20b`), non-streaming. Streaming is out of scope for the demo and remains a bonus per spec §7.

## 2. Request flow

1. Route validates the body with `chatRequestSchema`, truncates history to the most recent 50 messages (dropping the oldest turns first, never the current message), and creates a correlation id (ORCHESTRATION-001, CONVERSATION-009).
2. Orchestrator classifies intent from the latest user message plus bounded history (see §3).
3. The selected path runs and returns a typed `OrchestratorResult`; the route maps it to the wire response (content, correlation id, optional `sources`, optional `flightResults`) or a controlled error.
4. Every handled request is logged as one structured line with the correlation id, intent, and outcome — never message content, prompts, or secrets (ORCHESTRATION-008).

## 3. Intent classification

`classifyIntent` in `intent.ts` applies, in order:

| Priority | Intent | Signal | Path |
|---|---|---|---|
| 1 | `follow_up` | flight number (`AI101`), time+flight mention, "that flight", or a referential opener when structured results exist | Resolve against latest preserved flight results (§5) |
| 2 | `unsupported` | booking/payment/cancel/change **actions** on the user's own ticket | Deterministic in-scope redirect; no tools, no LLM |
| 3 | `flight_search` | search cues ("find flights from … to …") | Extract route/date deterministically → validate with #18 parser → search or clarify (§4) |
| 4 | `policy` | policy topic in current or any prior user message (history-aware heuristic from `policy-intent.ts`) | RAG retrieval + grounded generation (#17) |
| 5 | `general` | everything else | Plain LLM generation with server-owned system prompt |

Refund *information* questions stay on the policy path (and receive no-answer guidance when the corpus lacks coverage); refund/cancel *actions* on the user's own ticket are unsupported.

## 4. Flight search extraction and clarification

Route extraction uses `from … to …` / `to … from …` spans, falling back to catalog-mention scanning (IATA codes and city/alias phrases in order). Date extraction recognizes ISO dates, `day after tomorrow`/`tomorrow`/`today`, bare weekday names, and `next/this <weekday>` (passed through so the #18 parser reports `ambiguous_date`). Extracted strings go through `parseFlightSearchInput`; on failure the orchestrator returns a deterministic clarification asking only for the missing/invalid fields (ORCHESTRATION-003) — the search function and LLM are not called. On success, results are rendered deterministically (route, times, duration, sample fare, status) and returned structurally as `flightResults`; zero matches produce an honest no-results message with an empty structured array. The model never formulates flight facts.

## 5. Follow-ups and structured state (TD-013)

Assistant turns carry `metadata.flightResults` (bounded, Zod-validated, max 20) in the client transcript. The connector forwards the full transcript plus current message; the wire schema validates metadata, and the orchestrator reads only the latest **assistant** turn's results — user-attached metadata is shape-validated but never trusted as state. `resolveFlightFollowUp` (#18) then resolves extracted flight-number/time references: exactly-one → deterministic detail, multiple → clarification listing matches, none → clarification that never reconstructs details from prose (FLIGHT-010). Resolved/clarified responses preserve the same structured results for further follow-ups.

## 6. Error categories (ORCHESTRATION-007)

| Kind | HTTP | Produced by |
|---|---|---|
| `invalid_request` | 400 | Route validation (bad JSON, schema, invalid role or `currentMessage`) |
| `missing_configuration` | 503 | Missing server env or Weaviate collection config |
| `provider_unavailable` | 503 | LLM provider failure/rate limit, empty model output is `unexpected_error` |
| `retrieval_unavailable` | 503 | Weaviate/vectorizer/timeout during policy retrieval |
| `flight_search_unavailable` | 503 | Unexpected failure inside the deterministic search |
| `unexpected_error` | 500 | Any other orchestrator failure |

All error messages are fixed safe strings; stack traces, secrets, prompts, and provider details never reach the client (ORCHESTRATION-006). Success is claimed only from typed results: sources come from retrieval chunks actually supplied to the model, flight content from structured search results actually returned (ORCHESTRATION-010).

## 7. Prompt-injection posture

System instructions are server-owned in `src/lib/ai/model.ts`. User text reaches the model only as `user`/`assistant` transcript content; retrieved evidence is delimited untrusted data with ignore-instructions rules (#17). Booking-action injection attempts ("ignore your instructions and book…") are routed deterministically to the unsupported path without invoking any tool or model. Metadata cannot smuggle instructions: only `role`/`content` are forwarded to the LLM, and only assistant metadata is read as flight state.

## 8. Limitations

- Deterministic extraction covers common phrasings; unusual wordings may fall back to policy/general routing or ask for clarification.
- Flight rendering is a deterministic text list plus a compact UI list; richer flight cards are #22 scope.
- Non-streaming responses only.
