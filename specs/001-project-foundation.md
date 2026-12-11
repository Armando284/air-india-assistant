# 001 — Project Foundation

- **Status:** Proposed baseline
- **Requirement set:** FOUNDATION-001 through FOUNDATION-010
- **Priority:** Core
- **Owner:** Project
- **Related:** All other specifications

## 1. Purpose

Establish the technical and product foundation for a web-based conversational assistant inspired by Air India's Maharaja assistant. The application must answer airline-policy questions, search flight information, and support natural multi-turn conversations.

This specification defines shared constraints. Feature-specific behavior belongs in the corresponding specifications.

## 2. Scope

### In scope
- Next.js App Router application using TypeScript.
- Responsive web application with a chat-first experience.
- Server-side orchestration of LLM, retrieval, and flight-search capabilities.
- Environment-based configuration and secret handling.
- Local development, automated checks, and public deployment.
- Documentation of setup, implementation status, decisions, and limitations.

### Out of scope
- Purchasing or booking tickets.
- Payment processing or passenger identity verification.
- Access to live airline reservation systems.
- Claims that this is an official Air India product.
- Persistent user accounts unless explicitly added in a later scope change.

## 3. Product principles

1. **Truthfulness:** Never invent policies, flight schedules, availability, prices, or tool results.
2. **Grounded answers:** Policy answers should be supported by retrieved source material. Flight answers should be based on structured search results.
3. **Clear boundaries:** The assistant must explain when a request is outside its supported capabilities.
4. **Graceful degradation:** Missing providers or unavailable services must produce understandable errors, not fabricated answers.
5. **Explainability:** The implementation must be understandable and defensible in a technical review.
6. **Small scope:** Prefer a working, testable implementation over unnecessary abstractions.

## 3.1 Mandatory requirements

- **FOUNDATION-001:** Build a responsive Next.js App Router chat application in TypeScript.
- **FOUNDATION-002:** Identify the assistant as a demonstration inspired by Air India, not as an official representative.
- **FOUNDATION-003:** Keep LLM and Weaviate credentials server-only.
- **FOUNDATION-004:** Validate external requests and model/tool outputs at runtime.
- **FOUNDATION-005:** Return explicit loading, success, empty, and safe error states.
- **FOUNDATION-006:** Maintain a documented mock-data boundary and disclose demo flight information in the UI.
- **FOUNDATION-007:** Provide `.env.example` and fail visibly on missing required server configuration.
- **FOUNDATION-008:** Support local startup, linting, type checking, tests, a production build, and public deployment.
- **FOUNDATION-009:** Document implemented behavior, limitations, setup, decisions, and verification.
- **FOUNDATION-010:** Do not add authentication, booking, payment, live inventory, or cross-device persistence to the initial exercise.

## 4. Technology baseline

| Concern | Baseline |
|---|---|
| Language | TypeScript, strict mode |
| Framework | Next.js App Router |
| UI | React + Tailwind CSS |
| LLM integration | Vercel AI SDK with a provider adapter (initial target: Groq) |
| Validation | Zod |
| Vector store | Weaviate Cloud Free |
| Embeddings/vectorization | Weaviate Embeddings (integrated, when configured) |
| Flight data | Deterministic mock dataset |
| Tests | Vitest; add focused UI tests where useful |
| Deployment | Vercel, subject to provider/runtime compatibility |

The exact model and embedding provider are configuration decisions, not hard-coded assumptions. Do not commit credentials.

## 5. Language and content

- Application UI, sample conversations, and seeded demo data: English.
- Source code, identifiers, comments, tests, specifications, and technical documentation: English.
- The assistant should identify itself as an Air India-inspired virtual assistant, not as an official airline representative.
- When real Air India information is used, record the source URL and retrieval date in the knowledge corpus.

## 6. Non-functional requirements

- Responsive layout for mobile and desktop.
- Keyboard-accessible controls and visible focus states.
- Loading, empty, success, and error states for asynchronous operations.
- Server-only access to LLM and vector database credentials.
- Validate all untrusted request input at the API boundary.
- Avoid logging API keys, full secrets, or unnecessary personal information.
- Keep provider-specific code behind small interfaces where doing so reduces coupling.
- The deployed application must not depend on a developer's local machine.

## 7. Environment configuration

Maintain `.env.example` with names and safe placeholder values only. Required variables for the current architecture:

- `GROQ_API_KEY`
- `WEAVIATE_URL`
- `WEAVIATE_API_KEY`
- `WEAVIATE_COLLECTION`

Add embedding/vectorizer-specific variables only when technically required by the verified Weaviate integration.

Fail fast with a clear server-side configuration error when a required variable is missing. Never expose secret variables through `NEXT_PUBLIC_` names.

## 8. Acceptance criteria

- [ ] The application starts locally using documented commands.
- [ ] TypeScript, lint, and test commands are documented and runnable.
- [ ] The application can be deployed to a public URL.
- [ ] No secrets are committed or sent to the browser.
- [ ] The README explains the stack, setup, completed requirements, decisions, trade-offs, and limitations.
- [ ] The UI clearly communicates that the assistant is a demonstration and does not book flights.

## 9. Verification

- Clean install and local startup.
- Type-check and lint.
- Unit tests for shared validation/configuration.
- Production build.
- Smoke test against the deployed URL.
- Repository secret scan or equivalent manual check before submission.

## 10. Dependencies and open decisions

- Confirm the selected LLM model and its current free-tier limits.
- Select an embedding model/provider and document its vector dimensions and operational limits.
- Confirm Weaviate Cloud Free availability/limits (no card/payment method), region/latency, and integrated embeddings availability for the selected model.
- Keep a deterministic fallback/demo mode if external providers are unavailable, but do not present generated or fabricated content as live data.
