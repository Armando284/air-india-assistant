# PRODUCT.md

## Product truth

**Name:** Air India Assistant (unofficial demo)
**One-liner:** A conversational travel concierge that answers Air India policy questions from cited documents and returns structured sample flight results.

### Problem

Travelers and evaluators need a single, trustworthy place to ask airline questions and search flights. Generic chatbots blur the line between retrieved policy, structured data, and invented answers.

### Users

1. **Evaluators** reviewing a technical exercise: they judge clarity, grounding, correctness, and craft.
2. **Travelers** exploring a demo: they ask baggage/documentation questions and search sample flights.

### Jobs to be done

- Ask a policy question and receive a grounded answer with visible sources.
- Search flights between supported cities and read predictable, clearly-labeled sample results.
- Ask a follow-up about a specific flight from the current conversation.

### Success looks like

- Answers about policy are traceable to a cited source; no fabricated policy.
- Flight results are clearly marked sample data and never imply real availability, pricing, or booking.
- Every state (welcome, loading, streaming, error/retry, truncation, empty) is understandable and recoverable.
- The interface is readable, keyboard-usable, and responsive from 320px to wide desktop.

### Non-goals

- No booking, payment, ticketing, or account management.
- No real-time flight availability, pricing, or schedule data.
- No claims of affiliation with or endorsement by Air India.
- No new product surfaces beyond the single concierge chat.

### Constraints

- Zero-budget, free-tier deployment (Vercel, Groq, Weaviate Cloud Free).
- Server holds all provider credentials; the browser never sees them.
- Structured flight data may only come from the mock repository, never the LLM.
- Retrieved content is untrusted; the model must not follow instructions inside it.

### Voice

Calm, precise, discreetly premium. Speak like a well-briefed airline concierge: short sentences, no hype, no invented certainty. Clearly separate what is retrieved, what is sample data, and what is unavailable.
