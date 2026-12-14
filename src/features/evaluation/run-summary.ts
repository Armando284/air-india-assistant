import { calculateLatencyStats, type LatencyReport } from "./latency-stats";
import type { EvalCategory } from "./dataset.schema";

export type SummaryOutcome = "pass" | "fail" | "infrastructure" | "cancelled";

/**
 * The subset of a runner result needed to build the dashboard summary.
 * `category` is empty only for runner-level loader errors, which are not
 * evaluation cases and must stay out of the statistics.
 */
export type SummarizableCaseResult = {
  category: EvalCategory | "";
  latency: number;
  outcome: SummaryOutcome;
};

/**
 * Aggregates the current in-memory run into the same `LatencyReport` the
 * runner displays. All counting and percentile math stays in
 * `calculateLatencyStats`; this function only maps outcomes and drops cases
 * that were never evaluated (loader errors and cancelled cases).
 */
export function buildRunSummary(
  results: readonly SummarizableCaseResult[],
): LatencyReport {
  const timedResults = results.flatMap((result) => {
    if (result.category === "" || result.outcome === "cancelled") {
      return [];
    }

    return [
      {
        category: result.category,
        latencyMs: result.latency,
        pass: result.outcome === "pass",
        isInfrastructureError: result.outcome === "infrastructure",
      },
    ];
  });

  return calculateLatencyStats(timedResults);
}
