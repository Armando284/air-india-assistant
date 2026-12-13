import type { ChatSourceReference } from "@/features/chat/types";
import type {
  RetrievedChunk,
  RetrievalUnavailableReason,
} from "@/features/knowledge/retrieval/types";

import { SOURCE_ID_TO_URL, sourceIdToUrl, type EvalCase } from "./dataset.schema";

/**
 * Retrieval quality metric: source-id match.
 *
 * The retrieval metric is whether the chunks passed to grounding (deterministic
 * unit mode) or the sources returned to the user (HTTP mode) carry the
 * `sourceId` values the dataset expects for the case.
 *
 * Similarity scores (Weaviate certainty, 0..1) are ranking scores, not
 * calibrated probabilities that a chunk answers the question — see
 * `docs/rag-retrieval.md` §3. They are intentionally not used as a quality
 * gate here.
 *
 * The scorer is pure: no network, no LLM, no Weaviate calls, so `pnpm test`
 * stays deterministic.
 */

export type RetrievalObservation = {
  /** Chunks passed to grounding (deterministic unit mode). */
  chunks?: readonly RetrievedChunk[];
  /** Source references returned to the user (HTTP mode). */
  sources?: readonly ChatSourceReference[];
  /** Retrieval infrastructure failure, when present. */
  unavailable?: { reason: RetrievalUnavailableReason };
  correlationId?: string;
};

export type RetrievalCheck = {
  name: string;
  pass: boolean;
  reason?: string;
  sourceId?: string;
};

export type RetrievalScoreResult = {
  pass: boolean;
  infrastructureFailure: boolean;
  checks: RetrievalCheck[];
  correlationId?: string;
};

const URL_TO_SOURCE_ID = new Map(
  [...SOURCE_ID_TO_URL.entries()].map(([sourceId, url]) => [url, sourceId]),
);

function observedSourceIds(observation: RetrievalObservation): string[] {
  if (observation.chunks) {
    return [...observation.chunks].map((chunk) => chunk.sourceId);
  }
  if (observation.sources) {
    return observation.sources.map((source) => {
      const byUrl = URL_TO_SOURCE_ID.get(source.url);
      return byUrl ?? source.url;
    });
  }
  return [];
}

export function scoreRetrieval(
  caze: EvalCase,
  observation: RetrievalObservation,
): RetrievalScoreResult {
  const checks: RetrievalCheck[] = [];
  const expectedSourceIds = caze.expectedSourceIds ?? [];
  const expectAbstention = caze.expectAbstention === true;

  // Infrastructure failure takes precedence over quality scoring. A timeout or
  // configuration error is an infrastructure failure, not a wrong answer.
  if (observation.unavailable) {
    checks.push({
      name: "infrastructure_failure",
      pass: true,
      reason: `retrieval unavailable (${observation.unavailable.reason}); labeled as infrastructure failure, not a wrong answer`,
    });
    return {
      pass: false,
      infrastructureFailure: true,
      checks,
      correlationId: observation.correlationId,
    };
  }

  const observed = observedSourceIds(observation);
  const observedSet = new Set(observed);
  const expectedSet = new Set(expectedSourceIds);

  // Expected sources retrieved (hit / miss).
  const missing = expectedSourceIds.filter((id) => !observedSet.has(id));
  checks.push({
    name: "expected_sources_retrieved",
    pass: missing.length === 0,
    reason: missing.length === 0
      ? undefined
      : `expected sources not retrieved: ${missing
          .map((id) => `${id} (${sourceIdToUrl(id) ?? id})`)
          .join(", ")}`,
  });

  // Unexpected sources attached.
  const unexpected = observed.filter((id) => !expectedSet.has(id));
  if (unexpected.length > 0) {
    checks.push({
      name: "unexpected_sources",
      pass: false,
      reason: `unexpected sources attached: ${unexpected.join(", ")}`,
    });
  }

  // Abstention cases must not return grounded sources.
  if (expectAbstention) {
    const pass = observed.length === 0;
    checks.push({
      name: "abstention_with_sources",
      pass,
      reason: pass
        ? undefined
        : `abstention case returned ${observed.length} source(s)`,
    });
  }

  const pass = checks.every((check) => check.pass);

  return {
    pass,
    infrastructureFailure: false,
    checks,
    correlationId: observation.correlationId,
  };
}
