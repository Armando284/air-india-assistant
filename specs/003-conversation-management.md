# 003 — Conversation Management

- **Status:** Proposed baseline
- **Requirement set:** CONVERSATION-001 through CONVERSATION-010
- **Priority:** Core
- **Related:** 002, 007

## 1. Purpose

Maintain enough conversation history for the assistant to understand follow-up questions and resolve references to earlier messages or search results.

## 2. Scope

### In scope
- A conversation represented as an ordered sequence of messages.
- Sending relevant prior turns to the server.
- Server-side validation and bounded context construction.
- Clear/new conversation behavior.
- Follow-up resolution using previous turns and structured results.

### Out of scope
- Authentication and user profiles.
- Durable server-side history.
- Conversation sharing or export.
- Cross-device synchronization.

## 2.1 Mandatory requirements

- **CONVERSATION-001:** Preserve user and assistant message order in chronological order.
- **CONVERSATION-002:** Keep transcript, model context, and structured domain state as separate concepts.
- **CONVERSATION-003:** Send only validated, bounded prior context to the server.
- **CONVERSATION-004:** Reject empty, malformed, oversized, or unsupported chat payload roles.
- **CONVERSATION-005:** Retain latest structured flight results only for resolution within the current conversation.
- **CONVERSATION-006:** Resolve a unique flight follow-up from structured results and ask for clarification otherwise.
- **CONVERSATION-007:** Remove prior context and structured state after a new-chat action.
- **CONVERSATION-008:** Never accept a client-supplied system prompt or arbitrary tool definitions.
- **CONVERSATION-009:** Truncation must prefer recent turns and must not claim memory beyond retained context.
- **CONVERSATION-010:** Reload persistence is optional and must not be advertised unless implemented and tested.

## 3. Session model

For the initial exercise, conversation history is session-local and held by the client. Reload persistence is optional and must not be claimed unless implemented and tested. Do not introduce a database solely to store chat history unless a later requirement justifies it.

The client sends the current conversation context with each turn. The server validates the payload, applies a message-count / token-budget limit, and constructs the context sent to the model.

## 4. Conversation behavior

- Preserve message order.
- Include only supported roles and content shapes in the API request.
- Do not trust client-supplied system instructions, tool results, or internal metadata.
- The server owns the system prompt and tool definitions.
- Bound history to avoid unbounded request size. If older turns are omitted, preserve the most recent relevant context and avoid silently implying complete memory.
- A new conversation starts with no previous user turns.
- A follow-up such as “What about the 9:30 one?” should be resolved against the immediately relevant flight-search result when that result exists in the current conversation.
- If a reference is ambiguous or the relevant prior result is missing, ask a clarification question instead of guessing.

## 5. Context and state boundaries

Separate:
1. **Transcript:** messages shown to the visitor.
2. **Conversation context:** bounded messages sent to the model.
3. **Structured domain state:** validated flight-search results or retrieved source references needed for follow-up resolution.

Do not rely only on free-form assistant prose to recover flight details. Keep structured tool output available to the orchestrator for the current conversation.

## 6. API contract expectations

The chat endpoint accepts:
- Current user message.
- Bounded prior messages.
- Optional request identifier for tracing / deduplication.

It must reject:
- Empty or whitespace-only current messages.
- Unsupported roles.
- Oversized payloads.
- Malformed message structures.

The client must not be allowed to override the system prompt or submit arbitrary tool definitions.

## 7. Failure behavior

- If history is malformed, return a validation error.
- If history exceeds limits, apply the documented truncation policy or reject with a clear error.
- If a follow-up cannot be resolved safely, ask for clarification.
- If the conversation is cleared, the next turn must not include old messages.

## 8. Acceptance criteria

- [ ] The assistant can answer a follow-up that depends on an earlier turn.
- [ ] Conversation messages are sent in chronological order.
- [ ] The server validates the supplied history and bounds it by truncating the oldest turns first.
- [ ] The client cannot override privileged system instructions or tool definitions.
- [ ] New chat removes prior context from subsequent requests.
- [ ] Ambiguous references result in clarification, not invented details.
- [ ] No account-level or durable history is claimed unless implemented.

## 9. Verification

- Unit tests for message validation and context truncation.
- Integration test for a flight-search turn followed by “the 9:30 flight”.
- Test that clearing the conversation removes old context.
- Test malformed, oversized, and unsupported-role payloads.
