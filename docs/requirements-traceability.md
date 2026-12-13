# Requirements Traceability

Status meanings: `not-started`, `in-progress`, `verified`, or `investigation-required`. `verified` means every listed verification method has automated tests or documented evidence in the repository; `in-progress` means implementation and automated tests exist but at least one listed verification step (for example a deployed smoke test or manual pass) is still pending.

| Exercise requirement | Specification requirement(s) | Implementation issue(s) | Milestone | Verification method | Status |
|---|---|---|---|---|---|
| Polished responsive chat | FOUNDATION-001, CHAT-001 to CHAT-012 | #1 https://github.com/Armando284/air-india-assistant/issues/1, #6 https://github.com/Armando284/air-india-assistant/issues/6, #7 https://github.com/Armando284/air-india-assistant/issues/7, #8 https://github.com/Armando284/air-india-assistant/issues/8, #9 https://github.com/Armando284/air-india-assistant/issues/9, #10 https://github.com/Armando284/air-india-assistant/issues/10, #11 https://github.com/Armando284/air-india-assistant/issues/11, #22 https://github.com/Armando284/air-india-assistant/issues/22, #23 https://github.com/Armando284/air-india-assistant/issues/23, #54 https://github.com/Armando284/air-india-assistant/issues/54, #55 https://github.com/Armando284/air-india-assistant/issues/55 | M1/M2/M4 | Component tests, keyboard/responsive manual checks, E2E smoke | verified |
| Natural multi-turn conversation | CONVERSATION-001 to CONVERSATION-010 | #6 https://github.com/Armando284/air-india-assistant/issues/6, #10 https://github.com/Armando284/air-india-assistant/issues/10, #27 https://github.com/Armando284/air-india-assistant/issues/27, #19 https://github.com/Armando284/air-india-assistant/issues/19, #20 https://github.com/Armando284/air-india-assistant/issues/20, #21 https://github.com/Armando284/air-india-assistant/issues/21, #52 https://github.com/Armando284/air-india-assistant/issues/52 | M2/M3/M4 | Context truncation/validation tests, clear-context test, follow-up integration test | verified |
| Grounded airline policy/FAQ answers | INGEST-001 to INGEST-010, RAG-001 to RAG-010 | #14 https://github.com/Armando284/air-india-assistant/issues/14, #15 https://github.com/Armando284/air-india-assistant/issues/15, #16 https://github.com/Armando284/air-india-assistant/issues/16, #17 https://github.com/Armando284/air-india-assistant/issues/17, #21 https://github.com/Armando284/air-india-assistant/issues/21, #23 https://github.com/Armando284/air-india-assistant/issues/23 | M3/M4 | Retrieval fixtures, prompt-injection tests, source-citation checks, manual evaluation | verified |
| Vector database RAG | FOUNDATION-003, TD-004, TD-005, RAG-001 to RAG-010 | #2 https://github.com/Armando284/air-india-assistant/issues/2, #14 https://github.com/Armando284/air-india-assistant/issues/14, #15 https://github.com/Armando284/air-india-assistant/issues/15, #16 https://github.com/Armando284/air-india-assistant/issues/16, #17 https://github.com/Armando284/air-india-assistant/issues/17, #21 https://github.com/Armando284/air-india-assistant/issues/21 | M1/M3/M4 | Weaviate integration tests, dimension/config-mismatch tests, representative retrieval evaluation | verified |
| Deterministic mock flight search | FLIGHT-001 to FLIGHT-011 | #18 https://github.com/Armando284/air-india-assistant/issues/18, #19 https://github.com/Armando284/air-india-assistant/issues/19, #20 https://github.com/Armando284/air-india-assistant/issues/20, #21 https://github.com/Armando284/air-india-assistant/issues/21, #23 https://github.com/Armando284/air-india-assistant/issues/23 | M3/M4 | Schema/fixture/filter/sort tests, no-result/ambiguous-date tests, follow-up integration test, UI disclosure check | verified |
| LLM intent understanding and response generation | ORCHESTRATION-001 to ORCHESTRATION-010 | #12 https://github.com/Armando284/air-india-assistant/issues/12, #13 https://github.com/Armando284/air-india-assistant/issues/13, #19 https://github.com/Armando284/air-india-assistant/issues/19, #21 https://github.com/Armando284/air-india-assistant/issues/21, #24 https://github.com/Armando284/air-india-assistant/issues/24 | M3/M4 | Routing fixtures, provider-failure tests, prompt-injection tests, deployed response-quality smoke test | verified |
| Public deployment | FOUNDATION-008 | #1 https://github.com/Armando284/air-india-assistant/issues/1, #5 https://github.com/Armando284/air-india-assistant/issues/5, #25 https://github.com/Armando284/air-india-assistant/issues/25 | M1/M4 | Production build and deployed URL smoke test | verified |
| Technical documentation | FOUNDATION-009 | #4 https://github.com/Armando284/air-india-assistant/issues/4, #26 https://github.com/Armando284/air-india-assistant/issues/26 | M1/M4 | Documentation review and traceability completeness | verified |
| Safe demo boundaries | FOUNDATION-002, FOUNDATION-006, FOUNDATION-010, FLIGHT-007 | #3 https://github.com/Armando284/air-india-assistant/issues/3, #18 https://github.com/Armando284/air-india-assistant/issues/18, #23 https://github.com/Armando284/air-india-assistant/issues/23 | M1/M3/M4 | UI disclosure review and route/schema tests | verified |
| Security and failure handling | FOUNDATION-003, FOUNDATION-004, FOUNDATION-007, RAG-007, RAG-009, ORCHESTRATION-006 to ORCHESTRATION-010 | #2 https://github.com/Armando284/air-india-assistant/issues/2, #13 https://github.com/Armando284/air-india-assistant/issues/13, #17 https://github.com/Armando284/air-india-assistant/issues/17, #19 https://github.com/Armando284/air-india-assistant/issues/19, #20 https://github.com/Armando284/air-india-assistant/issues/20, #21 https://github.com/Armando284/air-india-assistant/issues/21, #24 https://github.com/Armando284/air-india-assistant/issues/24, #53 https://github.com/Armando284/air-india-assistant/issues/53 | M1/M3/M4 | Secret scan, validation tests, provider-failure tests, prompt-injection tests | verified |

### Remaining verification before submission

- `Public deployment` verified on 2026-12-13 against https://air-india-assistant.vercel.app/ (#25): `/`, `/api/health`, policy, flight search, follow-up, and invalid-request checks passed; no secrets found in the homepage HTML or client bundles.
- `LLM intent understanding and response generation` verified via automated routing, provider-failure, and prompt-injection tests plus the #25 deployed response-quality smoke test.
- `Polished responsive chat` verified on 2026-12-13: Tab order reached the suggested prompts and composer, focus-visible rings were present, Shift+Enter inserted a newline without sending, and Enter sent the message. Assistant Markdown now renders safely with readable emphasis, lists, and tables; unsafe links stay inert and wide tables scroll inside the message without page overflow at 375 px, 768 px, or 1440 px. Source links render correctly. Follow-up #56 tracks answers that stop mid-sentence at the 512-token output limit.

## Issue-to-requirement coverage (all created issues)

| Issue | Title | Spec refs | Milestone |
|---|---|---|---|
| #1 | M1: Initialize Next.js project structure and configuration | FOUNDATION-001, FOUNDATION-008 | M1 |
| #2 | M1: Add environment configuration and server-side validation | FOUNDATION-003, FOUNDATION-004, FOUNDATION-007 | M1 (closed, carried into migration) |
| #3 | M1: Add demo identity disclosure and mock-data boundary | FOUNDATION-002, FOUNDATION-006, CHAT-009, FLIGHT-007, FLIGHT-011 | M1 |
| #4 | M1: Finalize README and project documentation | FOUNDATION-009, FOUNDATION-008 | M1 |
| #5 | M1: Configure production build and Vercel deployment baseline | FOUNDATION-008, FOUNDATION-003, FOUNDATION-007 | M1 |
| #6 | M2: Implement chat message model and types | CHAT-002, CHAT-003, CONVERSATION-001, CONVERSATION-002 | M2 |
| #7 | M2: Implement chat UI shell, message list, and welcome state | CHAT-001, CHAT-003, CHAT-004, CHAT-005 | M2 |
| #8 | M2: Implement message composer with send behavior and duplicate-submit prevention | CHAT-002, CHAT-003, CHAT-008, CHAT-010 | M2 |
| #9 | M2: Implement loading, error, and retry states | CHAT-004, CHAT-006, FOUNDATION-005 | M2 |
| #10 | M2: Implement new conversation / clear conversation action | CHAT-007, CONVERSATION-007 | M2 |
| #11 | M2: Implement accessible controls, keyboard navigation, and reduced motion | CHAT-010, CHAT-011, CHAT-012 | M2 |
| #12 | M3: Research and select LLM provider and model | OQ-001, TD-002, TD-003 | M3 |
| #13 | M3: Implement LLM provider adapter and server-side chat API endpoint | ORCHESTRATION-001, ORCHESTRATION-006, ORCHESTRATION-007, FOUNDATION-004 | M3 |
| #14 | M3: Research and select embedding provider and model | OQ-002, TD-005, INGEST-005, RAG-002 | M3 |
| #15 | M3: Configure Weaviate collection and server-side client | TD-004, INGEST-005, INGEST-006, RAG-002, RAG-009 | M3 |
| #16 | M3: Implement knowledge ingestion pipeline | INGEST-001 to INGEST-010 | M3 |
| #17 | M3: Implement RAG retrieval service with grounding and provenance | RAG-001 to RAG-010 | M3 |
| #18 | M3: Implement mock flight dataset and search function | FLIGHT-001 to FLIGHT-011, TD-012 | M3 |
| #19 | M3: Implement AI orchestrator with intent routing and error handling | ORCHESTRATION-001 to ORCHESTRATION-010 | M3 |
| #20 | M4: Add unit tests for schemas, validation, and core logic | FOUNDATION-004, CONVERSATION-004, FLIGHT-003, testing-strategy | M4 |
| #21 | M4: Add integration tests for chat API and orchestration | ORCHESTRATION-002, ORCHESTRATION-007, INGEST-007, testing-strategy | M4 |
| #22 | M4: Add component tests for chat UI | CHAT-002, CHAT-003, CHAT-007, testing-strategy | M4 |
| #23 | M4: Add end-to-end tests for critical user flows | FOUNDATION-005, ORCHESTRATION-004, testing-strategy | M4 |
| #24 | M4: Perform security review and secret scan | FOUNDATION-003, FOUNDATION-004, FOUNDATION-007, ORCHESTRATION-006, RAG-007 | M4 |
| #25 | M4: Verify production build and deployment | FOUNDATION-008, FOUNDATION-003, deployment smoke test | M4 |
| #26 | M4: Finalize documentation and requirements traceability | FOUNDATION-009, traceability completeness | M4 |
| #27 | M2: Implement conversation context validation, truncation, and structured state | CONVERSATION-001 to CONVERSATION-010 | M2 |
| #52 | fix(conversation): truncate oldest history instead of rejecting over-limit conversations | CONVERSATION-009 | M4 |
| #53 | fix(security): sanitize /api/health provider error messages | FOUNDATION-003, FOUNDATION-004, FOUNDATION-007, ORCHESTRATION-006 | M4 |
| #54 | refactor(ui): remove development panels from the public homepage | CHAT-001, FOUNDATION-002, FOUNDATION-006, FOUNDATION-009 | M4 |
| #55 | fix(chat): render assistant Markdown safely and readably | CHAT-005 | M4 |
| #56 | fix(ai): surface truncated assistant responses instead of silent cutoff | CHAT-005, FOUNDATION-005 | M4 |

No implementation issue may be considered complete unless it is linked to at least one stable requirement in this document or the feature specification.
