# Air India Assistant

An in-progress technical exercise implementing an Air India-inspired conversational assistant. It demonstrates grounded policy answers, deterministic mock flight search, and contextual multi-turn conversation.

## Current status

The repository contains the Next.js foundation and approved specifications. Application features, tests, knowledge data, environment configuration, and deployment setup are not implemented yet. GitHub Issues are the implementation backlog.

## Planned stack

- Next.js App Router and React
- TypeScript in strict mode
- Tailwind CSS
- Zod
- Vercel AI SDK
- Groq for LLM generation (server-side, free tier; no card required for API access)
- Weaviate Cloud Free for vector storage and retrieval (with Weaviate Embeddings for vectorization when configured)
- Vitest for unit and integration tests
- Vercel for public deployment
- pnpm as the package manager

## Infrastructure decision (Groq + Weaviate)

This project uses **Groq + Weaviate Cloud Free** to satisfy the zero-budget / no-payment-method constraint:

- **Groq** provides LLM inference for assistant responses (server-side `GROQ_API_KEY`).
- **Weaviate Cloud Free** provides the vector database for RAG. Weaviate Embeddings can generate vectors inside Weaviate Cloud (no separate embedding API key required when using Weaviate-managed embeddings), subject to free-tier limits.
- OpenAI/Qdrant were removed from the active architecture to avoid paid/billing-required dependencies.
- Free tiers have quotas/limits and may change; verify current limits before deployment/demo.

## Local development

Install dependencies and start the development server:

```bash
corepack pnpm install
corepack pnpm dev
```

Open `http://localhost:3000`.

Copy `.env.example` to `.env` and provide server-side credentials before running provider-backed features. Never place secrets in source or use `NEXT_PUBLIC_` environment variables for them.

## Repository navigation

- `specs/` - feature requirements and acceptance criteria
- `docs/` - architecture, technical decisions, testing, deployment, and traceability
- `src/` - application source code
- `scripts/` - operational scripts such as knowledge ingestion

See [the project specifications](./specs/001-project-foundation.md) and [the architecture](./docs/architecture.md) for the implementation baseline.

## Demo and mock-data boundary

- This project is an unofficial demo inspired by Air India for a technical exercise. It is not affiliated with, endorsed by, or representative of Air India.
- The assistant must not claim to be an official Air India service or employee.
- Flight search uses a deterministic mock dataset only. Results are sample/demo data and must not be presented as real-time availability, real fares, or purchasable inventory.
- The product does not support booking, payment, ticket purchase, cancellation, reservation changes, or access to live airline reservation systems.
- Policy answers must be grounded in approved sources; missing evidence must be reported clearly instead of guessed.
