# Evaluation

`/eval` runs the versioned evaluation dataset against the real chat API and
shows a summary computed from the current in-memory run. It is a quality and
latency benchmark for this demo, not a load test and not a marketing score.

## Running locally

1. Configure `.env` with the required server-side variables
   (`GROQ_API_KEY`, `WEAVIATE_URL`, `WEAVIATE_API_KEY`, `WEAVIATE_COLLECTION`).
2. Ingest the knowledge corpus once if the collection is empty:
   `corepack pnpm ingest`.
3. Start the app: `corepack pnpm dev`.
4. Open `http://localhost:3000/eval` and choose **Run evaluation**.

The runner posts one case at a time to `/api/chat`. While a case is in flight a
live **Running** panel shows the category, case id, query, expected outcome, and
`Case n of total`. Cancelling stops later requests and keeps the completed case
results on screen; the summary is labelled **Partial run**.

## Dataset

- Canonical file: `data/eval-dataset.json`.
- Served copy: `public/eval-dataset.json`, generated from the canonical file by
  `scripts/generate-eval-dataset.ts`. Do not hand-edit the public copy; a test
  asserts both files stay byte-identical.
- Version: the top-level `version` field (date plus revision), displayed in the
  summary as **Dataset version**.
- Cases: 30 curated cases across `policy`, `flight_search`, `conversation`,
  `abstention`, and `malformed`. `src/features/evaluation/dataset.schema.ts`
  validates the shape, including per-category expected fields.

The current version is `2026-12-13.r1`. Change the version whenever case
expectations change, then regenerate the public copy.

## How a case is executed

Each case contains prior turns plus one current user turn. The runner sends the
prior turns as `messages` and the last turn as `currentMessage`, preserving
assistant metadata so follow-ups can resolve earlier structured results. It
validates the API's `sources` and `flightResults` through the same Zod schemas
the chat client uses, then scores the observed result with `scoreCase`
(`src/features/evaluation/score-case.ts`).

PASS/FAIL comes from the deterministic scorer, not from the HTTP `ok` field.

## Metric definitions

The summary counts outcomes and computes latency. The per-case list shows the
failed check names and reasons. The checks below are the quality metrics
currently surfaced on `/eval`.

| Display / check | Definition | Limitation |
| --- | --- | --- |
| **Total** | Cases evaluated in the current run. Cancelled cases and runner loader errors are excluded. | A cancelled run is a partial sample, not a full benchmark. |
| **Passed** | Cases where every deterministic check passed. | Passing checks are necessary, not proof the prose is ideal. |
| **Failed** | Cases where at least one deterministic check failed. | A failure may be a dataset/classifier mismatch rather than a product defect; inspect the reason. |
| **Infrastructure** | Cases that ended in a network error, timeout, or HTTP 5xx. | Not counted as a wrong answer, and excluded from the quality rate and latency. |
| **Quality success** | `passed / (passed + failed)`. Infrastructure failures are excluded from the denominator. | It is not the same as "all cases succeeded"; see the infrastructure count. |
| **`intent`** | `classifyIntent` over the case transcript matches `expectedIntent` (with the dataset's category mapping). | The classifier is a deterministic heuristic; pronoun-only follow-ups may classify as `follow_up` or `general`. |
| **`required_facts`** | Every `requiredFacts` substring appears in the answer after lowercase/whitespace normalization. | Substring presence does not prove the answer applied the fact with the right qualifiers, and it does not detect contradictions. |
| **`citations`** | Every `expectedSourceIds` entry resolves to an official URL and that URL appears in the returned `sources`. This is the HTTP-level retrieval source match. | Presence is checked, not whether each sentence is supported by the cited passage. |
| **`flight_correctness`** | Returned flight numbers exactly match `expectedFlightNumbers` (no missing, no extra), all routes exist in the mock dataset, or `expectNoFlights` returns zero flights. | It verifies deterministic mock fixtures, never real availability; exact-set matching means an unexpected extra route fails. |
| **`abstention`** | The answer equals the stable `NO_ANSWER_MESSAGE` or `UNSUPPORTED_MESSAGE` and contains no forbidden claim. | Exact message equality means a differently worded but honest refusal fails. |
| **`http_status`** | The observed HTTP status equals `expectHttpStatus` (used by `malformed` cases). | The orchestrator currently returns `200` with a clarification for incomplete flight input, so some malformed cases fail this check by design of the current contract. |
| **`no_forbidden_claims`** | None of the case's `forbiddenClaims` substrings appear in the answer. | A correct answer that repeats a forbidden phrase to negate it would still fail. |
| **Latency min / average / p50 / p95 / max** | Client-measured end-to-end duration of each `/api/chat` request, in milliseconds, with nearest-rank percentiles. Shown overall and by category. | See the latency limitation below. |

The separate retrieval scorer (`src/features/evaluation/retrieval-scorer.ts`)
applies the same source-id match in deterministic unit mode. `/eval` surfaces
retrieval quality through the `citations` check; similarity scores are not used
as a quality gate because they are ranking scores, not calibrated probabilities.

## Latency semantics and limits

Latency is the end-to-end time measured around one sequential `/api/chat`
request: network, validation, retrieval, generation, and response parsing. It
is **single-user sequential latency, not a load test**. It cannot be used to
claim concurrency, throughput, or p99 behavior, and it varies with model load
and provider latency. The summary labels the series "end-to-end API latency" on
purpose; there is no separate server-side model-generation timing yet.

## Quality failures vs infrastructure failures

- **Quality failure (`FAIL`)**: the API answered but a deterministic check
  failed (wrong intent, missing fact, missing citation, wrong flights, unstable
  abstention, unexpected status).
- **Infrastructure failure (`INFRASTRUCTURE`)**: the request did not produce a
  scorable answer — network error, timeout, or HTTP 5xx. It is reported
  separately and excluded from the quality rate and latency statistics.
- **Cancelled**: the run was aborted before the case completed. It is not
  counted in the summary.

## Production guidance

The public deployment includes `/eval`, but a full 30-case run sends 30 real
requests to Groq and Weaviate and spends free-tier quota. Keep full runs local.

For production, do a small manual smoke only:

- Open `/eval` and let a few cases finish, then cancel. The summary is labelled
  partial and should be treated as a spot check.
- Or exercise representative prompts in the chat UI: one policy question, one
  flight search with complete parameters, one follow-up, and one malformed
  input.
- Do not treat production smoke results as a benchmark, and do not repeatedly
  run the full dataset against the deployed app.

## Sample report

`docs/eval-sample-report.json` is a real snapshot produced by executing the
runner's scoring path against a local dev server (`http://localhost:3000`) on
2026-12-14, dataset version `2026-12-13.r1`, model `openai/gpt-oss-20b`. It
contains the dataset version, start and generation timestamps, model id,
aggregate totals, per-category counts and latency, and the per-case outcomes
with failure reasons.

The numbers are a snapshot, not a target. Model output is nondeterministic, and
a later run will differ. Regenerate the report after intentional dataset or
prompt changes rather than editing it by hand. The checked-in report contains no
API keys, bearer tokens, or credential-bearing URLs, and
`src/features/evaluation/sample-report.test.ts` guards its structure and secret
hygiene.

## Known gaps in the sample report

Every non-passing case in `docs/eval-sample-report.json` is mapped to a tracked
GitHub Issue. The failures are classified by type rather than lumped together:

| Failures | Type | Issue |
| --- | --- | --- |
| `f2`, `f4`, `f5` | Dataset/scorer defect: clarification is not an abstention and `f2` lacks a date | #93 |
| `m2`, `m3` | Contract decision: when the chat API should return HTTP 400 | #94 |
| `f1` | Dataset defect: expected flight is not in the relative-date fixtures | #95 |
| `c1` | Dataset defect: follow-up turn labeled `flight_search` | #96 |
| `p3`, `p9`, `c5` | Product bug: policy-detection false negatives and one false positive | #97 |
| `c4`, `f6` | Product bug: follow-up routing and flight-detail formatting | #98 |
| `p1`, `p10` | Product bug: grounded answers omit required source details | #99 |
| `a1`–`a5` | Contract decision: acceptable abstention wording and out-of-scope taxonomy | #100 |

Dataset and scorer issues (#93, #95, #96) change expectations, not product
behavior. Contract issues (#94, #100) need a product decision first. Product
bugs (#97, #98, #99) require implementation changes. Regenerate and re-commit
the sample report after any of these change.

## Model-assisted review

The optional review rubric (`src/features/evaluation/review-rubric.ts`) and
judge (`src/features/evaluation/judge.ts`) are advisory. They are off by
default, labelled model-assisted when used, and cannot turn a deterministic
failure into a pass. Model-assisted review is not ground truth, and the default
`pnpm test` path never calls a model.
