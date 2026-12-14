import { describe, expect, it } from "vitest";

import { calculateLatencyStats } from "./latency-stats";
import type { TimedCaseResult } from "./latency-stats";

function caze(overrides: Partial<TimedCaseResult> = {}): TimedCaseResult {
  return {
    category: "policy",
    latencyMs: 100,
    pass: true,
    isInfrastructureError: false,
    ...overrides,
  } as TimedCaseResult;
}

describe("calculateLatencyStats", () => {
  it("odd count: min, max, average, p50, p95", () => {
    // [10, 20, 30, 40, 50]: n=5
    // p50: ceil(0.5*5)=3 -> sorted[2]=30
    // p95: ceil(0.95*5)=5 -> sorted[4]=50
    const result = calculateLatencyStats([
      caze({ latencyMs: 50 }),
      caze({ latencyMs: 10 }),
      caze({ latencyMs: 30 }),
      caze({ latencyMs: 20 }),
      caze({ latencyMs: 40 }),
    ]);

    expect(result.overall.count).toBe(5);
    expect(result.overall.passCount).toBe(5);
    expect(result.overall.failCount).toBe(0);
    expect(result.overall.infraErrorCount).toBe(0);
    expect(result.overall.successRate).toBe(1);
    expect(result.overall.latency.min).toBe(10);
    expect(result.overall.latency.max).toBe(50);
    expect(result.overall.latency.average).toBe(30);
    expect(result.overall.latency.p50).toBe(30);
    expect(result.overall.latency.p95).toBe(50);
  });

  it("even count: p50 picks the lower middle under nearest-rank", () => {
    // [10, 20, 30, 40]: n=4
    // p50: ceil(0.5*4)=2 -> sorted[1]=20
    // p95: ceil(0.95*4)=4 -> sorted[3]=40
    const result = calculateLatencyStats([
      caze({ latencyMs: 40 }),
      caze({ latencyMs: 10 }),
      caze({ latencyMs: 20 }),
      caze({ latencyMs: 30 }),
    ]);

    expect(result.overall.count).toBe(4);
    expect(result.overall.latency.min).toBe(10);
    expect(result.overall.latency.max).toBe(40);
    expect(result.overall.latency.average).toBe(25);
    expect(result.overall.latency.p50).toBe(20);
    expect(result.overall.latency.p95).toBe(40);
  });

  it("single sample: every percentile returns that sample", () => {
    const result = calculateLatencyStats([caze({ latencyMs: 42 })]);

    expect(result.overall.count).toBe(1);
    expect(result.overall.latency.min).toBe(42);
    expect(result.overall.latency.max).toBe(42);
    expect(result.overall.latency.average).toBe(42);
    expect(result.overall.latency.p50).toBe(42);
    expect(result.overall.latency.p95).toBe(42);
  });

  it("empty list returns empty result with no placeholder numbers", () => {
    const result = calculateLatencyStats([]);

    expect(result.overall.count).toBe(0);
    expect(result.overall.passCount).toBe(0);
    expect(result.overall.failCount).toBe(0);
    expect(result.overall.infraErrorCount).toBe(0);
    expect(result.overall.successRate).toBe(null);
    expect(result.overall.latency.min).toBe(null);
    expect(result.overall.latency.max).toBe(null);
    expect(result.overall.latency.average).toBe(null);
    expect(result.overall.latency.p50).toBe(null);
    expect(result.overall.latency.p95).toBe(null);

    for (const category of Object.keys(
      result.byCategory,
    ) as (keyof typeof result.byCategory)[]) {
      expect(result.byCategory[category].count).toBe(0);
      expect(result.byCategory[category].successRate).toBe(null);
      expect(result.byCategory[category].latency.p50).toBe(null);
      expect(result.byCategory[category].latency.p95).toBe(null);
    }
  });

  it("category split does not mix policy timings into flight timings", () => {
    const result = calculateLatencyStats([
      caze({ category: "policy", latencyMs: 100 }),
      caze({ category: "policy", latencyMs: 200 }),
      caze({ category: "flight_search", latencyMs: 500 }),
      caze({ category: "flight_search", latencyMs: 600 }),
    ]);

    expect(result.byCategory.policy.latency.p50).toBe(100);
    expect(result.byCategory.policy.latency.p95).toBe(200);
    expect(result.byCategory.flight_search.latency.p50).toBe(500);
    expect(result.byCategory.flight_search.latency.p95).toBe(600);
    expect(result.byCategory.conversation.latency.p50).toBe(null);
    expect(result.byCategory.abstention.latency.p50).toBe(null);
    expect(result.byCategory.malformed.latency.p50).toBe(null);
  });

  it("infrastructure failures are excluded from success rate and counted separately", () => {
    const result = calculateLatencyStats([
      caze({ pass: true }),
      caze({ pass: false }),
      caze({ isInfrastructureError: true }),
    ]);

    expect(result.overall.count).toBe(3);
    expect(result.overall.passCount).toBe(1);
    expect(result.overall.failCount).toBe(1);
    expect(result.overall.infraErrorCount).toBe(1);
    // success rate over completed quality checks only (1 pass / 1 fail = 0.5)
    expect(result.overall.successRate).toBe(0.5);
  });

  it("null latency (failed before timestamp) is excluded from latency stats", () => {
    const result = calculateLatencyStats([
      caze({ latencyMs: null }),
      caze({ latencyMs: 100 }),
    ]);

    expect(result.overall.count).toBe(2);
    expect(result.overall.latency.min).toBe(100);
    expect(result.overall.latency.max).toBe(100);
    expect(result.overall.latency.average).toBe(100);
    expect(result.overall.latency.p50).toBe(100);
    expect(result.overall.latency.p95).toBe(100);
  });

  it("labels the series end-to-end API latency", () => {
    const result = calculateLatencyStats([caze()]);
    expect(result.series).toBe("end-to-end API latency");
  });

  it("rounds displayed milliseconds to integers", () => {
    const result = calculateLatencyStats([
      caze({ latencyMs: 10.4 }),
      caze({ latencyMs: 10.6 }),
    ]);

    expect(result.overall.latency.average).toBe(11); // (10.4 + 10.6) / 2 = 10.5 -> 11? JS rounds half up? Actually Math.round(10.5) = 11
    expect(result.overall.latency.p50).toBe(10);
    expect(result.overall.latency.p95).toBe(11);
  });
});
