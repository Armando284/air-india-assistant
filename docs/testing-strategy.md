# Testing Strategy

## Test levels

- **Unit tests:** Zod schemas, environment parsing, airport resolution, date parsing, fixture filtering, chunk normalization, stable IDs, context truncation, routing decisions, and error mapping.
- **Integration tests:** Chat API validation, flight search followed by a follow-up, policy retrieval followed by grounded generation, provider failures, Weaviate failures, and ingestion idempotency.
- **Component tests:** Composer behavior, duplicate-submit prevention, loading/error/retry states, new-chat confirmation, and safe message rendering.
- **End-to-end tests:** One policy question, one flight search, one follow-up, one unsupported request, and one provider-unavailable scenario.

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
