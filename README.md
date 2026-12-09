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
- Groq or a verified alternative for LLM generation
- Qdrant Cloud for vector retrieval
- Vitest for unit and integration tests
- Vercel for public deployment
- pnpm as the package manager

## Local development

Install dependencies and start the development server:

```bash
corepack pnpm install
corepack pnpm dev
```

Open `http://localhost:3000`.

Before implementation is complete, provider credentials and the ingestion workflow are not yet available. Do not place secrets in source or use `NEXT_PUBLIC_` environment variables for them.

## Repository navigation

- `specs/` - feature requirements and acceptance criteria
- `docs/` - architecture, technical decisions, testing, deployment, and traceability
- `src/` - application source code
- `scripts/` - operational scripts such as knowledge ingestion

See [the project specifications](./specs/001-project-foundation.md) and [the architecture](./docs/architecture.md) for the implementation baseline.

## Scope boundary

This demo does not represent an official Air India service. It will not provide live flight inventory, real fares, ticket purchase, payment, cancellation, or reservation operations. Mock flight results must be labeled as sample data.
