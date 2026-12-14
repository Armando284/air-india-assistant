import { describe, expect, it } from "vitest";

import { buildRunSummary, type SummarizableCaseResult } from "./run-summary";

function result(
  overrides: Partial<SummarizableCaseResult> = {},
): SummarizableCaseResult {
  return {
    category: "policy",
    latency: 100,
    outcome: "pass",
    ...overrides,
  };
}

describe("buildRunSummary", () => {
  it("aggregates totals, success rate, and latency by category", () => {
    const report = buildRunSummary([
      result({ category: "policy", latency: 100, outcome: "pass" }),
      result({ category: "policy", latency: 200, outcome: "fail" }),
      result({ category: "flight_search", latency: 300, outcome: "pass" }),
      result({ category: "flight_search", latency: 400, outcome: "infrastructure" }),
    ]);

    expect(report.overall.count).toBe(4);
    expect(report.overall.passCount).toBe(2);
    expect(report.overall.failCount).toBe(1);
    expect(report.overall.infraErrorCount).toBe(1);
    // Infrastructure failures are excluded from the quality success rate.
    expect(report.overall.successRate).toBeCloseTo(2 / 3);

    // Infrastructure latency is excluded by the latency module.
    expect(report.overall.latency).toEqual({
      min: 100,
      max: 300,
      average: 200,
      p50: 200,
      p95: 300,
    });

    expect(report.byCategory.policy).toMatchObject({
      count: 2,
      passCount: 1,
      failCount: 1,
      infraErrorCount: 0,
      successRate: 0.5,
    });
    expect(report.byCategory.policy.latency).toEqual({
      min: 100,
      max: 200,
      average: 150,
      p50: 100,
      p95: 200,
    });

    expect(report.byCategory.flight_search).toMatchObject({
      count: 2,
      passCount: 1,
      failCount: 0,
      infraErrorCount: 1,
      successRate: 1,
    });
    expect(report.byCategory.flight_search.latency).toEqual({
      min: 300,
      max: 300,
      average: 300,
      p50: 300,
      p95: 300,
    });
  });

  it("drops cancelled cases and runner loader errors", () => {
    const report = buildRunSummary([
      result({ category: "conversation", latency: 500, outcome: "cancelled" }),
      result({ category: "", latency: 0, outcome: "infrastructure" }),
    ]);

    expect(report.overall.count).toBe(0);
    expect(report.overall.successRate).toBe(null);
    expect(report.overall.latency.p50).toBe(null);
    expect(report.byCategory.conversation.count).toBe(0);
  });

  it("returns no fabricated figures for an empty run", () => {
    const report = buildRunSummary([]);

    expect(report.overall.count).toBe(0);
    expect(report.overall.successRate).toBe(null);
    expect(report.overall.latency).toEqual({
      min: null,
      max: null,
      average: null,
      p50: null,
      p95: null,
    });
  });
});
