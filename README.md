# Air India Assistant

An in-progress technical exercise implementing an Air India-inspired conversational assistant. The goal is a production-quality demo that can answer grounded airline-policy questions, perform deterministic mock flight searches, and maintain multi-turn context.

## Demo and scope boundary

- This project is an **unofficial demo** inspired by Air India. It is not affiliated with, endorsed by, or representative of Air India.
- Flight search uses a **deterministic mock dataset only**. Results are sample/demo data and must not be presented as real-time availability, real fares, or purchasable inventory.
- The product does **not** support booking, payment, ticket purchase, cancellation, reservation changes, or access to live airline reservation systems.
- Policy answers must be grounded in approved sources; missing evidence must be reported clearly instead of guessed.

## Current implementation status

Implemented (foundation/demo baseline):
- Next.js App Router + TypeScript strict project setup (`pnpm`, lint, typecheck, Vitest, production build).
- Server-side environment validation with Zod (`src/lib/env.ts`) and `.env.example`.
- Groq + Weaviate Cloud architecture configuration (zero-budget / no-card required services).
- Server-side integration health checks (Groq + Weaviate) and a home-page status panel for local verification.
- Visible demo disclosure and mock-data labeling (including temporary sample flight-results preview).

Not implemented yet (tracked in GitHub Issues):
- Chat UI/API conversation flow, RAG ingestion/retrieval, real flight-search tool/orchestrator wiring, end-to-end user flows, deployment verification.

## Stack

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4
- Zod (runtime validation)
- Vercel AI SDK + `@ai-sdk/groq` (Groq LLM integration)
- `weaviate-client` (Weaviate Cloud vector DB integration)
- Vitest + Testing Library (tests)
- pnpm (package manager)

## Architecture / decisions (summary)

- Groq is used for server-side LLM inference.
- Weaviate Cloud Free is used for vector storage/retrieval; Weaviate Embeddings (integrated) is the preferred vectorization path when verified.
- Secrets are server-only (`GROQ_API_KEY`, `WEAVIATE_URL`, `WEAVIATE_API_KEY`, `WEAVIATE_COLLECTION`); never use `NEXT_PUBLIC_` for secrets.
- RAG answers must be grounded in retrieved sources; mock flight results must come only from deterministic fixtures.
- See: `docs/architecture.md`, `docs/technical-decisions.md`, `docs/deployment.md`, `specs/`.

## Local setup

### Prerequisites
- Node.js (LTS recommended)
- `corepack` (for pnpm)

### Install
```bash
corepack pnpm install
```

### Configure environment
```bash
cp .env.example .env
```
Fill `.env` with valid server-side values (do not commit secrets). Required variables:
- `GROQ_API_KEY` — Groq API key for server-side LLM calls
- `WEAVIATE_URL` — Weaviate Cloud cluster REST endpoint
- `WEAVIATE_API_KEY` — Weaviate API key
- `WEAVIATE_COLLECTION` — Weaviate collection name for knowledge index

### Run locally
```bash
corepack pnpm dev
```
Open `http://localhost:3000`. The home page shows a server-side Groq/Weaviate integration status panel (refresh to re-run checks).

Optional:
- `GROQ_HEALTHCHECK_MODEL` — override the Groq model used by the health check.

## Scripts / verification

```bash
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
corepack pnpm dev
```

## Deployment (Vercel)

1. Import the GitHub repository into Vercel.
2. Configure the same server-side environment variables in Vercel Project Settings (no `NEXT_PUBLIC_` secrets).
3. Deploy and run smoke checks (`/`, `/api/health`, and future chat flows).
4. Confirm Groq/Weaviate free-tier limits, model/vectorizer availability, and that no secrets appear in client bundles/logs.

See `docs/deployment.md` for the deployment checklist.

## Repository navigation

- `specs/` — feature requirements and acceptance criteria
- `docs/` — architecture, decisions, testing, deployment, traceability
- `src/` — application code
- `src/app/api/health/` — server-side integration health endpoint

## Limitations / trade-offs

- Free-tier services (Groq/Weaviate) have quotas/rate limits and may change.
- External integration checks depend on valid credentials/network access; failures are reported but not fabricated as success.
- Current UI is a foundation/status page, not the final chat experience.
- No authentication, persistence, booking, or live airline data. 
