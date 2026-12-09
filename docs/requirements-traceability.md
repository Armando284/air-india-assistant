# Requirements Traceability

Status meanings: `not-started`, `investigation-required`, or `verified`.

| Exercise requirement | Specification requirement(s) | Implementation issue(s) | Verification method | Status |
|---|---|---|---|---|
| Polished responsive chat | FOUNDATION-001, CHAT-001 to CHAT-012 | Pending backlog creation | Component tests and responsive manual checks | not-started |
| Natural multi-turn conversation | CONVERSATION-001 to CONVERSATION-010 | Pending backlog creation | Context, clearing, malformed-payload, and follow-up tests | not-started |
| Grounded airline policy/FAQ answers | INGEST-001 to INGEST-010, RAG-001 to RAG-010 | Pending backlog creation | Retrieval fixtures, prompt-injection tests, source-citation checks | not-started |
| Vector database RAG | FOUNDATION-003, TD-004, TD-005, RAG-001 to RAG-010 | Pending backlog creation | Qdrant integration tests and representative retrieval evaluation | not-started |
| Deterministic mock flight search | FLIGHT-001 to FLIGHT-011 | Pending backlog creation | Schema, fixture, filtering, sorting, empty-result, and follow-up tests | not-started |
| LLM intent understanding and response generation | ORCHESTRATION-001 to ORCHESTRATION-010 | Pending backlog creation | Routing fixtures and provider-failure tests | not-started |
| Public deployment | FOUNDATION-008 | Pending backlog creation | Production build and deployed URL smoke test | not-started |
| Technical documentation | FOUNDATION-009 | Audit issues and README updates | Documentation review and traceability completeness | in-progress |
| Safe demo boundaries | FOUNDATION-002, FOUNDATION-006, FOUNDATION-010, FLIGHT-007 | Pending backlog creation | UI disclosure review and route/schema tests | not-started |
| Security and failure handling | FOUNDATION-003, FOUNDATION-004, FOUNDATION-007, RAG-007, RAG-009, ORCHESTRATION-006 to ORCHESTRATION-010 | Pending backlog creation | Secret scan, validation tests, provider-failure tests | not-started |

No implementation issue may be considered complete unless it is linked to at least one stable requirement in this document or the feature specification.
