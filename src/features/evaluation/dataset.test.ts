import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { evalDatasetSchema } from "./dataset.schema";
import { chatRequestSchema } from "@/features/chat/types";

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..");
const CANONICAL_PATH = join(REPO_ROOT, "data", "eval-dataset.json");
const PUBLIC_PATH = join(REPO_ROOT, "public", "eval-dataset.json");

function loadDataset(path: string) {
  return JSON.parse(readFileSync(path, "utf8"));
}

const dataset = evalDatasetSchema.parse(loadDataset(CANONICAL_PATH));

describe("eval dataset schema", () => {
  it("parses the canonical versioned dataset", () => {
    expect(dataset.version).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(dataset.cases.length).toBeGreaterThanOrEqual(30);
  });

  it("meets the category coverage minimums", () => {
    const counts: Record<string, number> = {};
    for (const c of dataset.cases) {
      counts[c.category] = (counts[c.category] ?? 0) + 1;
    }
    expect(counts["policy"] ?? 0).toBeGreaterThanOrEqual(10);
    expect(counts["flight_search"] ?? 0).toBeGreaterThanOrEqual(6);
    expect(counts["conversation"] ?? 0).toBeGreaterThanOrEqual(5);
    expect(counts["abstention"] ?? 0).toBeGreaterThanOrEqual(5);
    expect(counts["malformed"] ?? 0).toBeGreaterThanOrEqual(4);
  });

  it("requires category-specific expectation fields", () => {
    const base = {
      id: "x",
      category: "policy" as const,
      expectedIntent: "policy",
      turns: [
        { id: "x-1", role: "user" as const, content: "q", createdAt: "2026-12-12T10:00:00.000Z" },
      ],
    };

    expect(() =>
      evalDatasetSchema.parse({
        version: "2026-12-13.r1",
        cases: [{ ...base, expectedSourceIds: undefined }],
      }),
    ).toThrow();

    expect(() =>
      evalDatasetSchema.parse({
        version: "2026-12-13.r1",
        cases: [{ ...base, category: "malformed" }],
      }),
    ).toThrow();

    expect(() =>
      evalDatasetSchema.parse({
        version: "2026-12-13.r1",
        cases: [{ ...base, category: "flight_search" }],
      }),
    ).toThrow();

    expect(() =>
      evalDatasetSchema.parse({
        version: "2026-12-13.r1",
        cases: [{ ...base, category: "abstention", expectAbstention: true }],
      }),
    ).toThrow();
  });
});

describe("multi-turn cases", () => {
  it("parse as valid chat requests under chatRequestSchema", () => {
    for (const c of dataset.cases.filter((c) => c.category === "conversation")) {
      const [current, ...history] = [...c.turns].reverse();
      const request = {
        messages: history,
        currentMessage: current,
      };
      expect(() => chatRequestSchema.parse(request)).not.toThrow();
      expect(current.role).toBe("user");
    }
  });
});

describe("public/canonical sync", () => {
  it("keeps public/eval-dataset.json identical to the canonical file", () => {
    const canonical = loadDataset(CANONICAL_PATH);
    const publicCopy = loadDataset(PUBLIC_PATH);
    expect(publicCopy).toEqual(canonical);
    expect(() => evalDatasetSchema.parse(publicCopy)).not.toThrow();
  });
});
