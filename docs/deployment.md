# Deployment

## Target

The initial deployment target is Vercel. The public deployment must use server-side environment variables and must not depend on a developer's local machine.

## Vercel baseline

- `vercel.json` pins the framework and commands:
  - Install: `corepack pnpm install --frozen-lockfile`
  - Build: `corepack pnpm build`
- No `outputDirectory` override is required for Next.js.
- Required server-side environment variables (configure in Vercel Project Settings, never as `NEXT_PUBLIC_`):
  - `GROQ_API_KEY`
  - `WEAVIATE_URL`
  - `WEAVIATE_API_KEY`
  - `WEAVIATE_COLLECTION`
- Optional: `GROQ_HEALTHCHECK_MODEL` (server-side only) for the `/` status panel and `/api/health`.
- Groq compatibility is verified for `openai/gpt-oss-20b` with `ai@7.1.2` and `@ai-sdk/groq@4.0.92`.

## Environment

Maintain `.env.example` with placeholder names only. Current required server-side variables: `GROQ_API_KEY`, `WEAVIATE_URL`, `WEAVIATE_API_KEY`, `WEAVIATE_COLLECTION`. Add variables only when technically required and verified. Secret variables must never use a `NEXT_PUBLIC_` prefix.

## Pre-deployment checks

- Document the exact Groq model and Weaviate vectorizer/model configuration.
- Confirm Groq and Weaviate Cloud Free current free-tier limits (no card/payment method required for required services).
- For Groq, the account observed during verification returned `1000` request and `8000` token limits in rate-limit headers. View the provider's current limits page for the live account because limits can change.
- Confirm vector dimensions/vectorizer settings and Weaviate collection configuration match ingestion and query.
- Run ingestion before evaluating the deployed RAG workflow.
- Verify the production build and server route behavior.
- Test streaming if enabled and provide a non-streaming fallback.
- Check cold-start and function-duration constraints.
- Run a secret scan and remove any provider credentials from source or logs.

## Smoke test

Open the deployed URL and verify:
- The demo identity and flight-data disclosure are visible.
- A policy question returns retrieved sources or honest no-answer guidance.
- A fixture flight search returns clearly labeled mock results.
- A follow-up resolves a structured result or asks for clarification.
- Provider/Weaviate failure states remain safe and understandable.
- `/api/health` reports integration status without exposing secrets.
