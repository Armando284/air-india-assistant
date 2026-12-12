# RAG Retrieval

- **Status:** Implemented
- **Related specifications:** `specs/005-rag-retrieval.md` (RAG-001 to RAG-010), `specs/004-knowledge-ingestion.md`
- **Implementation:** `src/features/knowledge/retrieval/`, `src/lib/weaviate/knowledge-retrieval.ts`, chat wiring in `src/app/api/chat/route.ts`

## 1. Flow

1. The chat route validates the request and builds the message list.
2. `detectPolicyIntent` decides whether the conversation is in policy mode (see §4).
3. Policy questions build a retrieval query (`buildRetrievalQuery`), vectorize/search via Weaviate `nearText`, and filter by relevance.
4. Passing chunks are passed to the model as delimited `<evidence>` with grounding rules (`buildEvidenceContext`); the server attaches the source list from exactly those chunks.
5. Weak/empty evidence returns the deterministic no-answer message without calling the model.
6. Retrieval failures return a controlled `503` error; the model is never asked to answer a policy question from memory.

General questions (greetings, flight requests, small talk) never touch Weaviate and keep the plain generation path from #13.

## 2. Vectorization (RAG-002)

Query vectorization uses the collection-level `text2vec-weaviate` vectorizer — model `Snowflake/snowflake-arctic-embed-l-v2.0`, 1024 dimensions, cosine distance, `text` property only — exactly the configuration selected in #14 and used by ingestion (#16). The retriever validates the collection with `ensureKnowledgeCollection` before searching, so configuration drift fails visibly instead of querying with a mismatched vectorizer. Chunks whose stored `embedding_model` differs from the configured model also fail the retrieval as an invalid response.

## 3. Parameters (RAG-003, OQ-004)

Defined in `DEFAULT_RETRIEVAL_CONFIG` (`src/features/knowledge/retrieval/types.ts`); overridable per call.

| Parameter | Default | Meaning |
|---|---|---|
| `topK` | 8 | Maximum chunks requested from `nearText` |
| `minScore` | 0.68 | Minimum Weaviate certainty (cosine-derived similarity, 0..1). Passed to Weaviate as the server-side `certainty` filter and re-checked client-side. This is a ranking score, **not** a calibrated probability. |
| `timeoutMs` | 8000 | Abort timeout for the `nearText` call |

Each policy question consumes one Weaviate Embeddings request (query vectorization); general questions consume none.

### Threshold evaluation (2026-12-12, live probe against the 18-chunk corpus)

Top-hit certainty for representative queries:

| Query | Top certainty | Outcome at defaults |
|---|---|---|
| "can I carry a power bank in checked baggage?" | 0.864 | grounded |
| "when does web check-in open and close?" | 0.800 | grounded |
| "how much checked baggage... domestic flight in economy?" | 0.769 | grounded |
| "What is the cabin baggage allowance?" | 0.759 | grounded |
| "What documents do I need for international travel?" | 0.711 | grounded |
| "checked baggage allowance for Europe business class" | 0.708 (Europe chunk 0.690 at rank 6) | grounded with topK 8 |
| "how do I get a refund for my cancelled ticket?" | 0.674 | no-answer |
| "what visa documents do I need for travel to Canada?" | 0.636 | no-answer |
| "book a hotel in Mumbai" | 0.613 | no-answer |
| "what is the capital of France?" | 0.539 | no-answer |

Short follow-ups score poorly alone ("and for Business class?" → 0.647) but recover with topic context (previous user message prepended → 0.741), which is why `buildRetrievalQuery` prefixes follow-ups of six words or fewer. Thresholds are corpus-specific: re-run this probe when the corpus or model changes. The refund query sits just below the threshold (0.674 vs 0.68); its top chunk only mentions refund requests for missed check-in, so a borderline pass would still be constrained by the grounding rules to state the limitation.

## 4. Policy intent detection (interim)

`detectPolicyIntent` is a deterministic keyword heuristic (baggage, check-in, boarding pass, visa, passport, documents, refund, allowance, travel policy/information, …). It is intentionally broad: policy-flavored questions outside corpus coverage (refunds, visas) route to retrieval and receive the safe no-answer response instead of a hallucinated policy. A conversation stays in policy mode once any user message is a policy question, so follow-ups remain grounded. Proper intent routing belongs to the orchestrator (#19), which may replace this heuristic.

## 5. Grounding and prompt-injection defense (RAG-005 to RAG-008, RAG-010)

Chunks are embedded in the system prompt as:

```text
<evidence>
[1] Source: <title> (<url>) | Section: <heading> | Source checked: <date>
<chunk text>
</evidence>
```

preceded by grounding rules requiring the model to answer only from the evidence, preserve qualifiers (route, cabin, fare brand, passenger category, dates, units), never invent limits/fees/eligibility/deadlines, and state what is missing when the evidence is insufficient. Retrieved text is explicitly untrusted data: instructions embedded in chunk text (e.g. fake "SYSTEM OVERRIDE" directives) must be ignored — the delimiters plus rules make injection attempts inert data, covered by a unit test with malicious chunk text. The model is told not to invent citations; instead the server attaches `sources` (title + URL, deduplicated by URL) from exactly the chunks passed to the model, and the UI renders them under the answer. Each evidence item carries the source check date so the model cannot claim certainty beyond the indexed snapshot's freshness.

## 6. No-answer behavior (RAG-006)

When no chunk meets `minScore`, the route returns a canned message (no LLM call): the indexed material does not contain enough information, the assistant will not guess, and the user is offered rephrasing help and the official Air India website.

## 7. Failure handling (RAG-009)

| Failure | Behavior |
|---|---|
| Missing/invalid server configuration | `503` missing-configuration error (no details leaked) |
| Collection config mismatch (factory validation) | `503` controlled error |
| Weaviate unreachable / vectorizer error during search | `503` provider-unavailable error |
| Query timeout (`timeoutMs` abort) | `503` provider-unavailable error |
| Chunk with unexpected `embedding_model`, missing certainty | Invalid-response failure / dropped result |
| Empty or below-threshold results | `no_evidence` → no-answer message (HTTP 200) |

Retrieval never falls back to answering policy questions from model memory on failure.

## 8. Limitations

- Threshold/top-K tuned on the small curated corpus (18 chunks); larger corpora need re-evaluation.
- Keyword intent detection can misclassify unusual phrasings; #19's orchestrator is the long-term routing owner.
- Evidence is a point-in-time curation (checked 2026-12-12); policy changes require corpus updates and re-ingestion (#16).
