# 008 — Server Chat API and LLM Provider Adapter

- **Status:** Proposed baseline
- **Requirement set:** CHAT-API-001 through CHAT-API-009
- **Priority:** Core
- **Related:** 002, 003, 007
- **Implements issue:** #13 (M3: Implement LLM provider adapter and server-side chat API endpoint)

## 1. Purpose

Provide a server-side chat API endpoint and an isolated Groq LLM provider adapter so that the chat UI can submit a user message (plus bounded transcript) and receive a verified assistant response. All provider credentials, privileged prompts, and routing logic stay server-side.

## 2. Scope

### In scope
- `POST /api/chat` route validating the request body with Zod (`chatRequestSchema`).
- A server-side LLM provider adapter wrapping `@ai-sdk/groq` + `ai` `generateText`.
- Server-owned Air India assistant system prompt (never sent by the client).
- Bounded conversation context from validated client-supplied history.
- Correlation identifier generated per request and logged server-side.
- Controlled error categories: invalid request, missing configuration, provider unavailable/rate-limited, internal unexpected error.
- Safe user-facing messages; no stack traces, secrets, or privileged prompts returned to the browser.
- Wiring the UI `sendMessage` to call `/api/chat`.

### Out of scope
- RAG retrieval (spec 005, issue #17).
- Flight search tool and routing (spec 006, issues #18/#19).
- Multi-turn intent classification beyond the general response path.
- Streaming (bonus; non-streaming fallback is acceptable per spec 007).
- Durable conversation storage.

## 3. Data contracts

### Request
Validated against `chatRequestSchema` from `@/features/chat/types`:
- `messages`: array of `{ id, role: "user"|"assistant", content, createdAt }`.
- `currentMessage`: a `user` message.
- System/tool messages and arbitrary tool arguments are rejected.

### Response (success)
```json
{ "ok": true, "content": "<assistant text>", "correlationId": "<id>" }
```

### Response (error)
```json
{ "ok": false, "error": "<user-safe message>", "correlationId": "<id>" }
```
HTTP status maps to error category (400 invalid request, 503 provider unavailable, 500 unexpected).

## 4. Behavior

1. Generate a correlation identifier for the request.
2. Validate and bound the request body (history length capped).
3. Build server-owned system instructions (Air India persona, demo boundaries).
4. Call the Groq provider adapter with the validated messages.
5. Return the assistant text with the correlation identifier.
6. On any failure, return a safe user-facing message; log correlation ID + non-sensitive diagnostics only.

## 5. Error handling

| Category | HTTP status | User-facing message | Logged |
|---|---|---|---|
| Invalid request | 400 | "Invalid request. Please check your message and try again." | correlation ID + validation issues |
| Missing configuration | 503 | "The assistant is temporarily unavailable. Please try again later." | correlation ID + missing var name (no value) |
| Provider unavailable / rate-limited | 503 | "The assistant is temporarily unavailable. Please try again in a moment." | correlation ID + provider error class (no key) |
| Unexpected error | 500 | "Something went wrong while sending your message. Please try again." | correlation ID + error type (no stack) |

Never return stack traces, API keys, or the system prompt to the client.

## 6. Security considerations

- `GROQ_API_KEY` is read only server-side via `getServerEnv()`.
- The system prompt is constructed server-only; the client cannot influence it.
- Client-supplied history is validated and bounded; no system/tool roles accepted.
- Errors never leak provider internals or secrets.

## 7. Acceptance criteria

- [ ] `POST /api/chat` validates a well-formed request and returns `ok: true` with assistant content.
- [ ] `POST /api/chat` rejects invalid bodies (bad role, missing `currentMessage`) with `ok: false` and a 400 status.
- [ ] `POST /api/chat` accepts oversized history by truncating the oldest turns first, preserving the current message and the most recent context.
- [ ] The LLM provider adapter calls Groq via `generateText` with the verified model `openai/gpt-oss-20b`.
- [ ] Provider failures return a controlled 503 with a safe message; no API key leaked.
- [ ] Every response includes a correlation identifier.
- [ ] The UI `sendMessage` calls `/api/chat` and renders the assistant response.
- [ ] Unit tests cover validation, provider success/failure, and error mapping.
- [ ] Type checking, linting, and the production build pass.

## 8. Verification

- Unit tests for the provider adapter (success, provider error, missing config).
- Unit tests for the chat API route (valid request, invalid body, error mapping).
- Component test for the UI wiring (send message → assistant response rendered).
- Manual smoke test: send a message through the chat UI and observe a response.
