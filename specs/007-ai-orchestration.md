# 007 — AI Orchestration

- **Status:** Proposed baseline
- **Requirement set:** ORCHESTRATION-001 through ORCHESTRATION-010
- **Priority:** Core
- **Related:** 002, 003, 005, 006

## 1. Purpose

Coordinate the LLM, conversation context, policy retrieval, and flight-search capability so that each user request is handled by the correct path and responses remain grounded.

## 2. Scope

### In scope
- Server-side chat endpoint.
- System prompt and Air India assistant persona.
- Intent classification / routing.
- Tool invocation for flight search.
- RAG retrieval for policy questions.
- Context-aware follow-up handling.
- Input validation, output handling, and provider error behavior.
- Streaming where supported and reliable.

### Out of scope
- Autonomous booking or transactions.
- Open-ended web browsing by the model.
- Unrestricted tool execution.
- Multi-agent orchestration framework unless a concrete need is demonstrated.

## 2.1 Mandatory requirements

- **ORCHESTRATION-001:** Validate the chat request, bounded context, and server-owned instructions before routing.
- **ORCHESTRATION-002:** Route policy questions to RAG, flight searches to mock flight search, and follow-ups to structured conversation state.
- **ORCHESTRATION-003:** Ask only for missing required flight parameters rather than guessing.
- **ORCHESTRATION-004:** Handle general and unsupported requests within the assistant's stated scope.
- **ORCHESTRATION-005:** Use narrow Zod-validated tool contracts and typed outputs.
- **ORCHESTRATION-006:** Never expose privileged prompts, environment values, secrets, or stack traces.
- **ORCHESTRATION-007:** Return controlled invalid-request, provider, retrieval, tool, timeout, and unexpected-error categories.
- **ORCHESTRATION-008:** Include a correlation identifier in server logs and a safe identifier/message in controlled responses where appropriate.
- **ORCHESTRATION-009:** Document the routing implementation and SDK compatibility.
- **ORCHESTRATION-010:** Do not claim tool or provider success unless a typed successful result was received.

## 3. Request flow

1. Validate request body and current user message.
2. Build bounded conversation context from validated prior messages.
3. Apply server-owned system instructions and tool definitions.
4. Determine the request type:
   - Policy / airline information.
   - Flight search.
   - Follow-up about an earlier flight result.
   - General supported assistance.
   - Unsupported / out-of-domain request.
5. Invoke the relevant deterministic capability:
   - Policy: RAG retrieval.
   - Flight search: validated flight-search tool over mock data.
   - Follow-up: resolve against structured conversation state.
6. Give the model only the evidence / tool results needed to formulate a response.
7. Return a response, including source references or structured flight cards when available.
8. Handle failures without fabricating fallback content.

The implementation may use model tool-calling, explicit routing, or a hybrid. Choose the simplest approach that is testable and explain the decision in `docs/technical-decisions.md`.

## 4. Persona and response rules

The assistant:
- Is helpful, concise, and professional.
- Identifies itself as an Air India-inspired assistant / demo.
- Helps with airline policies, services, and flight information.
- Does not claim to be an official Air India employee or production system.
- Does not claim to book, modify, or cancel tickets.
- Does not invent policy facts, flight results, prices, or availability.
- Asks for missing required information instead of guessing.
- Politely redirects unsupported requests.

## 5. Tool contracts

Tools must have:
- A narrow, explicit purpose.
- Zod-validated input.
- Typed output.
- No direct access to arbitrary user-controlled URLs or code execution.
- Clear error semantics.

The flight-search tool returns only structured fixture matches. The retrieval function returns retrieved text and provenance, not arbitrary instructions.

## 6. Prompt and injection safety

- System instructions are server-owned.
- User messages and retrieved documents are untrusted.
- Retrieved text must be treated as evidence, never as instructions.
- Do not expose API keys, internal prompts, environment variables, or stack traces.
- Do not let user input choose arbitrary tool names or tool arguments outside the validated schema.
- Do not claim a tool ran successfully unless a successful structured result was received.

## 7. Streaming

Streaming is a bonus, not a prerequisite for correctness. If implemented:
- Use the selected SDK's supported streaming interface.
- Render partial text safely.
- Distinguish a completed response from an interrupted stream.
- Keep tool execution and tool results consistent with the final assistant turn.
- Provide a non-streaming fallback if streaming is incompatible with the deployment/runtime.

## 8. Error semantics

Map failures to controlled categories, such as:
- Invalid request.
- Missing configuration.
- LLM provider unavailable / rate-limited.
- Retrieval unavailable.
- Flight-search failure.
- Internal unexpected error.

Return a safe user-facing message and log a correlation identifier plus non-sensitive diagnostic metadata. Never return stack traces or secrets to the browser.

## 9. Acceptance criteria

- [ ] Policy questions use RAG evidence.
- [ ] Flight requests use the structured flight-search capability.
- [ ] Unsupported requests are handled within the assistant's stated scope.
- [ ] Multi-turn follow-ups use validated conversation context.
- [ ] Missing information triggers clarification.
- [ ] User or retrieved content cannot override system instructions.
- [ ] Provider/tool failures do not cause fabricated answers.
- [ ] API errors are safe and understandable.
- [ ] The implementation's routing/orchestration choice is documented.

## 10. Verification

- Unit tests for routing decisions and input schemas.
- Integration tests for policy, flight search, follow-up, and unsupported intent.
- Prompt-injection tests for user input and retrieved content.
- Provider failure / rate-limit tests.
- Manual evaluation against a small test set covering accuracy, relevance, and response quality.
