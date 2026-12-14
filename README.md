# Air India Assistant

A technical exercise implementing an Air India-inspired conversational assistant. The goal is a production-quality demo that can answer grounded airline-policy questions, perform deterministic mock flight searches, and maintain multi-turn context.

## Live deployment

Deployed at: https://air-india-assistant.vercel.app/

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
- Server-side integration health checks (Groq + Weaviate) via `/api/health` and a local-only `/dev/integrations` panel for development verification.
- Deterministic knowledge ingestion (`pnpm ingest`) over a curated official Air India corpus, with stable chunk IDs, provenance metadata, vectorization via Weaviate Embeddings, and idempotent upserts into the knowledge collection.
- Grounded RAG retrieval in the chat path: policy questions retrieve evidence from Weaviate, answers preserve source qualifiers, weak evidence returns honest no-answer guidance, retrieved text is treated as untrusted data, and server-verified source links are shown with the answer. See `docs/rag-retrieval.md`.
- Mock flight search domain layer: documented airport catalog (IATA/city resolution), deterministic version-controlled fixtures, Zod-validated search input, Asia/Kolkata relative-date policy, departure-time sorting, honest zero results, and mock-data labeling. See `docs/flight-search.md`.
- Server-side AI orchestrator in the chat path: deterministic intent routing (policy → RAG, flight search → mock search with clarification for missing parameters, follow-ups → structured conversation state, booking actions → in-scope redirect, general → LLM), controlled error categories, and correlation-id logging. See `docs/ai-orchestration.md`.
- Visible demo disclosure and mock-data labeling, including labels on rendered mock flight results.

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
Open `http://localhost:3000`. The home page is chat-first; local integration diagnostics are available at `http://localhost:3000/dev/integrations` (gated off in production builds, where it returns 404).

Optional:
- `GROQ_HEALTHCHECK_MODEL` — override the Groq model used by the health check.

## Scripts / verification

```bash
corepack pnpm lint
corepack pnpm exec tsc --noEmit
corepack pnpm test
corepack pnpm build
corepack pnpm dev
corepack pnpm ingest
```

`pnpm ingest` loads `.env` when present, validates the curated corpus in `data/knowledge/`, and idempotently indexes it into `WEAVIATE_COLLECTION`. Re-running with an unchanged corpus performs no embeddings. See `docs/knowledge-ingestion.md` for the corpus, metadata, quota assumptions, and update procedure.

## Evaluation

`/eval` runs the versioned 30-case dataset against the real chat API and shows
totals, per-category counts, quality success, per-check failure reasons, and
end-to-end latency (min, average, p50, p95, max). Before a run the page shows an
empty state; a cancelled run is labelled partial. Figures come only from the
current in-memory run.

```bash
corepack pnpm dev
# open http://localhost:3000/eval and choose "Run evaluation"
```

The canonical dataset is `data/eval-dataset.json` (currently version
`2026-12-13.r1`); `public/eval-dataset.json` is generated from it. A full
production run spends Groq and Weaviate free-tier quota, so keep full runs local
and use a small manual smoke against the deployed app. See
`docs/evaluation.md` for metric definitions, latency limitations, production
guidance, and the checked-in real sample report (`docs/eval-sample-report.json`).

## Deployment (Vercel)

1. Import the GitHub repository into Vercel.
2. Configure the same server-side environment variables in Vercel Project Settings (no `NEXT_PUBLIC_` secrets).
3. Deploy and run smoke checks (`/`, `/api/health`, and the chat flows).
4. Confirm Groq/Weaviate free-tier limits, model/vectorizer availability, and that no secrets appear in client bundles/logs.

See `docs/deployment.md` for the deployment checklist.

## Repository navigation

- `specs/` — feature requirements and acceptance criteria
- `docs/` — architecture, decisions, testing, deployment, traceability, evaluation, and knowledge ingestion
- `src/` — application code
- `src/features/knowledge/ingestion/` — normalization, chunking, and ingestion orchestration
- `scripts/ingest-knowledge.ts` — reproducible ingestion command
- `data/knowledge/` — curated official policy sources
- `src/app/api/health/` — server-side integration health endpoint

## Limitations / trade-offs

- Free-tier services (Groq/Weaviate) have quotas/rate limits and may change.
- External integration checks depend on valid credentials/network access; failures are reported but not fabricated as success.
- Chat UI/API are wired end-to-end: grounded RAG retrieval for policy questions, deterministic mock flight search with clarification prompts, and structured follow-up resolution within a conversation.
- No authentication, persistence, booking, or live airline data.
