import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { DEFAULT_GROQ_MODEL } from "@/lib/ai/model-config";

import { evalCategorySchema } from "./dataset.schema";

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");
const SAMPLE_PATH = join(REPO_ROOT, "docs", "eval-sample-report.json");
const CANONICAL_DATASET_PATH = join(REPO_ROOT, "data", "eval-dataset.json");

type Latency = {
  min: number | null;
  average: number | null;
  p50: number | null;
  p95: number | null;
  max: number | null;
};

type CategoryStats = {
  count: number;
  passCount: number;
  failCount: number;
  infraErrorCount: number;
  successRate: number | null;
  latency: Latency;
};

type SampleReport = {
  datasetVersion: string;
  generatedAt: string;
  startedAt: string;
  model: string;
  environment: string;
  mode: string;
  totals: {
    cases: number;
    passed: number;
    failed: number;
    infrastructure: number;
    qualitySuccessRate: number | null;
  };
  latencyMs: Latency;
  byCategory: Record<string, CategoryStats>;
  cases: Array<{
    id: string;
    category: string;
    outcome: "pass" | "fail" | "infrastructure";
  }>;
};

const rawReport = readFileSync(SAMPLE_PATH, "utf8");
const report = JSON.parse(rawReport) as SampleReport;
const canonicalDataset = JSON.parse(
  readFileSync(CANONICAL_DATASET_PATH, "utf8"),
) as { version: string };

const categories = evalCategorySchema.options;

function isIsoTimestamp(value: string): boolean {
  return !Number.isNaN(Date.parse(value)) && value.includes("T");
}

describe("committed eval sample report", () => {
  it("records the dataset version, a timestamp, and the model id", () => {
    expect(report.datasetVersion).toBe(canonicalDataset.version);
    expect(isIsoTimestamp(report.generatedAt)).toBe(true);
    expect(isIsoTimestamp(report.startedAt)).toBe(true);
    expect(report.model).toBe(DEFAULT_GROQ_MODEL);
    expect(report.environment.length).toBeGreaterThan(0);
    expect(report.mode).toMatch(/sequential/i);
  });

  it("keeps totals internally consistent with the real per-case outcomes", () => {
    const { totals, cases } = report;

    expect(totals.cases).toBe(cases.length);
    expect(totals.passed + totals.failed + totals.infrastructure).toBe(
      totals.cases,
    );
    expect(cases.filter((c) => c.outcome === "pass")).toHaveLength(
      totals.passed,
    );
    expect(cases.filter((c) => c.outcome === "fail")).toHaveLength(
      totals.failed,
    );
    expect(cases.filter((c) => c.outcome === "infrastructure")).toHaveLength(
      totals.infrastructure,
    );

    const completed = totals.passed + totals.failed;
    expect(totals.qualitySuccessRate).toBe(
      completed > 0 ? totals.passed / completed : null,
    );
  });

  it("groups the same outcomes by category without inventing rows", () => {
    expect(Object.keys(report.byCategory).sort()).toEqual([...categories].sort());

    const byCategory = Object.values(report.byCategory);
    expect(byCategory.reduce((sum, s) => sum + s.count, 0)).toBe(
      report.totals.cases,
    );
    expect(byCategory.reduce((sum, s) => sum + s.passCount, 0)).toBe(
      report.totals.passed,
    );
    expect(byCategory.reduce((sum, s) => sum + s.failCount, 0)).toBe(
      report.totals.failed,
    );
    expect(byCategory.reduce((sum, s) => sum + s.infraErrorCount, 0)).toBe(
      report.totals.infrastructure,
    );

    for (const stats of byCategory) {
      expect(stats.count).toBe(
        stats.passCount + stats.failCount + stats.infraErrorCount,
      );
    }
  });

  it("reports ordered latency figures for the sequential run", () => {
    const { min, average, p50, p95, max } = report.latencyMs;

    expect([min, average, p50, p95, max].every((n) => typeof n === "number")).toBe(
      true,
    );
    expect(min!).toBeLessThanOrEqual(average!);
    expect(average!).toBeLessThanOrEqual(max!);
    expect(min!).toBeLessThanOrEqual(p50!);
    expect(p50!).toBeLessThanOrEqual(p95!);
    expect(p95!).toBeLessThanOrEqual(max!);
  });

  it("contains no API keys, bearer tokens, or credential-bearing URLs", () => {
    const forbidden = [
      /gsk_[A-Za-z0-9]/u,
      /sk-[A-Za-z0-9]{8,}/u,
      /Bearer\s+[A-Za-z0-9._-]+/iu,
      /GROQ_API_KEY/u,
      /WEAVIATE_API_KEY/u,
      /WEAVIATE_URL/u,
      /:\/\/[^\s/@]+:[^\s/@]+@/u,
    ];

    for (const pattern of forbidden) {
      expect(rawReport).not.toMatch(pattern);
    }
  });
});
