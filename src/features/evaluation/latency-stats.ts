import type { EvalCategory } from "./dataset.schema";

/**
 * One evaluated case's timing and outcome.
 *
 * `latencyMs` is null when the case failed before a response timestamp
 * existed (for example a malformed request rejected before any timing
 * could be recorded). Null latencies are excluded from all latency
 * statistics.
 */
export type TimedCaseResult = {
  category: EvalCategory;
  latencyMs: number | null;
  pass: boolean;
  isInfrastructureError: boolean;
};

export type LatencyBreakdown = {
  min: number | null;
  max: number | null;
  average: number | null;
  p50: number | null;
  p95: number | null;
};

export type LatencyStats = {
  count: number;
  passCount: number;
  failCount: number;
  infraErrorCount: number;
  successRate: number | null;
  latency: LatencyBreakdown;
};

export type LatencyReport = {
  series: "end-to-end API latency";
  overall: LatencyStats;
  byCategory: Record<EvalCategory, LatencyStats>;
};

const EMPTY_LATENCY: LatencyBreakdown = {
  min: null,
  max: null,
  average: null,
  p50: null,
  p95: null,
};

function emptyStats(): LatencyStats {
  return {
    count: 0,
    passCount: 0,
    failCount: 0,
    infraErrorCount: 0,
    successRate: null,
    latency: { ...EMPTY_LATENCY },
  };
}

/**
 * Nearest-rank percentile method.
 *
 * Sort values ascending. For percentile p (0..100), rank = ceil(p/100 * n)
 * (1-indexed); the value at sorted[rank - 1] is returned. With a single
 * sample every percentile returns that sample. With no samples, returns
 * null.
 *
 * This is intentionally not linear interpolation so results are stable and
 * easy to verify by hand.
 */
function nearestRankPercentile(
  sorted: readonly number[],
  percentile: number,
): number | null {
  const n = sorted.length;
  if (n === 0) {
    return null;
  }
  const rank = Math.ceil((percentile / 100) * n);
  const index = Math.max(1, Math.min(rank, n)) - 1;
  return sorted[index];
}

function roundMs(value: number | null): number | null {
  return value == null ? null : Math.round(value);
}

function computeLatencyBreakdown(
  latencies: readonly number[],
): LatencyBreakdown {
  if (latencies.length === 0) {
    return { ...EMPTY_LATENCY };
  }
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    min: roundMs(sorted[0]),
    max: roundMs(sorted[sorted.length - 1]),
    average: roundMs(sum / sorted.length),
    p50: roundMs(nearestRankPercentile(sorted, 50)),
    p95: roundMs(nearestRankPercentile(sorted, 95)),
  };
}

function computeStats(cases: readonly TimedCaseResult[]): LatencyStats {
  const stats = emptyStats();
  stats.count = cases.length;

  const latencies: number[] = [];
  for (const caze of cases) {
    if (caze.isInfrastructureError) {
      stats.infraErrorCount += 1;
      continue;
    }
    if (caze.pass) {
      stats.passCount += 1;
    } else {
      stats.failCount += 1;
    }
    if (caze.latencyMs != null) {
      latencies.push(caze.latencyMs);
    }
  }

  const completed = stats.passCount + stats.failCount;
  stats.successRate =
    completed > 0 ? stats.passCount / completed : null;
  stats.latency = computeLatencyBreakdown(latencies);

  return stats;
}

/**
 * Calculates latency statistics for evaluation results.
 *
 * Series is labeled "end-to-end API latency" — the measured duration is
 * end-to-end API latency for one sequential request (network, validation,
 * retrieval, generation), not concurrency or load-test results. A later
 * streaming or server change that exposes model generation time should be
 * added as a second series named "model generation"; this module does not
 * add that series until the server actually measures it.
 *
 * Runs sequentially: per-case timings must not be presented as concurrency
 * or load-test results.
 */
export function calculateLatencyStats(
  cases: readonly TimedCaseResult[],
): LatencyReport {
  const byCategory: Record<EvalCategory, LatencyStats> = {
    policy: emptyStats(),
    flight_search: emptyStats(),
    conversation: emptyStats(),
    abstention: emptyStats(),
    malformed: emptyStats(),
  };

  const casesByCategory: Record<EvalCategory, TimedCaseResult[]> = {
    policy: [],
    flight_search: [],
    conversation: [],
    abstention: [],
    malformed: [],
  };

  for (const caze of cases) {
    casesByCategory[caze.category].push(caze);
  }

  for (const category of Object.keys(
    casesByCategory,
  ) as EvalCategory[]) {
    byCategory[category] = computeStats(casesByCategory[category]);
  }

  const overall = computeStats(cases);

  return {
    series: "end-to-end API latency",
    overall,
    byCategory,
  };
}
