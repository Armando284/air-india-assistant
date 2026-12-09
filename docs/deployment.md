# Deployment

## Target

The initial deployment target is Vercel. The public deployment must use server-side environment variables and must not depend on a developer's local machine.

## Environment

Maintain `.env.example` with placeholder names only. Required names will be finalized after provider and embedding investigations. Secret variables must never use a `NEXT_PUBLIC_` prefix.

## Pre-deployment checks

- Document the exact LLM model and embedding model/version.
- Confirm Groq or the selected LLM provider's current free-tier behavior.
- Confirm embedding dimensions and Qdrant collection vector size.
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
- Provider/Qdrant failure states remain safe and understandable.
