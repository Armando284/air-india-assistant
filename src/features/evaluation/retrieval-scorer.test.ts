import { describe, expect, it } from "vitest";

import { scoreRetrieval, type RetrievalObservation } from "./retrieval-scorer";
import { SOURCE_ID_TO_URL } from "./dataset.schema";
import type { EvalCase } from "./dataset.schema";
import type { ChatSourceReference } from "@/features/chat/types";
import type { RetrievedChunk } from "@/features/knowledge/retrieval/types";

const CABIN = "air-india-cabin-baggage-allowance";
const CHECKED = "air-india-checked-baggage-allowance";

function chunk(sourceId: string): RetrievedChunk {
  return {
    chunkId: `chunk-${sourceId}`,
    sourceId,
    sourceUrl: `https://www.airindia.com/${sourceId}`,
    sourceTitle: sourceId,
    retrievedAt: "2026-12-12T00:00:00Z",
    contentHash: "hash",
    sectionTitle: "Section",
    language: "en",
    text: "sample text",
    embeddingModel: "model",
    score: 0.9,
  };
}

function source(url: string): ChatSourceReference {
  return { title: "Source", url, snippet: "snippet" };
}

function policyCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "p1",
    category: "policy",
    expectedIntent: "policy",
    turns: [{ id: "t1", role: "user", content: "cabin baggage?", createdAt: "2026-12-12T10:00:00.000Z" }],
    expectedSourceIds: [CABIN],
    requiredFacts: ["7 kg"],
    ...overrides,
  } as EvalCase;
}

function observation(overrides: Partial<RetrievalObservation> = {}): RetrievalObservation {
  return { ...overrides };
}

function checkByName(result: ReturnType<typeof scoreRetrieval>, name: string) {
  const check = result.checks.find((c) => c.name === name);
  expect(check).toBeDefined();
  return check as NonNullable<typeof check>;
}

describe("scoreRetrieval hit", () => {
  it("passes when retrieved chunks carry the expected source id", () => {
    const result = scoreRetrieval(policyCase(), observation({ chunks: [chunk(CABIN)] }));
    expect(checkByName(result, "expected_sources_retrieved").pass).toBe(true);
    expect(result.pass).toBe(true);
    expect(result.infrastructureFailure).toBe(false);
  });

  it("passes when all expected sources are retrieved among several chunks", () => {
    const result = scoreRetrieval(
      policyCase({ expectedSourceIds: [CABIN, CHECKED] }),
      observation({ chunks: [chunk(CHECKED), chunk(CABIN)] }),
    );
    expect(checkByName(result, "expected_sources_retrieved").pass).toBe(true);
    expect(result.pass).toBe(true);
  });
});

describe("scoreRetrieval miss", () => {
  it("fails and names the missing source id", () => {
    const result = scoreRetrieval(
      policyCase({ expectedSourceIds: [CABIN, CHECKED] }),
      observation({ chunks: [chunk(CABIN)] }),
    );
    const check = checkByName(result, "expected_sources_retrieved");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain(CHECKED);
    expect(result.pass).toBe(false);
  });

  it("fails when a different source is retrieved", () => {
    const result = scoreRetrieval(policyCase(), observation({ chunks: [chunk(CHECKED)] }));
    const check = checkByName(result, "expected_sources_retrieved");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain(CABIN);
    expect(result.pass).toBe(false);
  });
});

describe("scoreRetrieval unexpected sources", () => {
  it("fails when chunks include a source not expected", () => {
    const result = scoreRetrieval(
      policyCase(),
      observation({ chunks: [chunk(CABIN), chunk(CHECKED)] }),
    );
    const check = checkByName(result, "unexpected_sources");
    expect(check.pass).toBe(false);
    expect(check.reason).toContain(CHECKED);
    expect(result.pass).toBe(false);
  });

  it("passes when only expected sources are returned", () => {
    const result = scoreRetrieval(
      policyCase({ expectedSourceIds: [CABIN, CHECKED] }),
      observation({ chunks: [chunk(CABIN), chunk(CHECKED)] }),
    );
    expect(result.pass).toBe(true);
  });
});

describe("scoreRetrieval abstention with sources", () => {
  it("fails when an abstention case returns any source", () => {
    const result = scoreRetrieval(
      policyCase({ expectAbstention: true, expectedSourceIds: [] }),
      observation({ chunks: [chunk(CABIN)] }),
    );
    const check = checkByName(result, "abstention_with_sources");
    expect(check.pass).toBe(false);
    expect(result.pass).toBe(false);
  });

  it("passes when an abstention case returns no sources", () => {
    const result = scoreRetrieval(
      policyCase({ expectAbstention: true, expectedSourceIds: [] }),
      observation({ chunks: [] }),
    );
    expect(checkByName(result, "abstention_with_sources").pass).toBe(true);
    expect(result.pass).toBe(true);
  });
});

describe("scoreRetrieval unavailable retrieval", () => {
  it("labels a timeout as infrastructure failure, not a wrong answer", () => {
    const result = scoreRetrieval(
      policyCase(),
      observation({ unavailable: { reason: "timeout" } }),
    );
    expect(result.infrastructureFailure).toBe(true);
    expect(result.pass).toBe(false);
    const infra = checkByName(result, "infrastructure_failure");
    expect(infra.pass).toBe(true);
    expect(infra.reason).toContain("timeout");
    expect(infra.reason).toContain("infrastructure failure, not a wrong answer");
    // No wrong-answer quality check should fail.
    expect(result.checks.some((c) => c.name === "expected_sources_retrieved" && !c.pass)).toBe(false);
  });

  it("labels a configuration error as infrastructure failure", () => {
    const result = scoreRetrieval(
      policyCase(),
      observation({ unavailable: { reason: "configuration" } }),
    );
    expect(result.infrastructureFailure).toBe(true);
    expect(result.pass).toBe(false);
  });
});

describe("scoreRetrieval HTTP mode (mocked chat response)", () => {
  it("passes when returned sources match the expected source ids", () => {
    const cabinUrl = SOURCE_ID_TO_URL.get(CABIN)!;
    const result = scoreRetrieval(
      policyCase(),
      observation({ sources: [source(cabinUrl)] }),
    );
    expect(checkByName(result, "expected_sources_retrieved").pass).toBe(true);
    expect(result.pass).toBe(true);
    expect(result.infrastructureFailure).toBe(false);
  });

  it("fails when returned sources do not match the expected source ids", () => {
    const result = scoreRetrieval(
      policyCase({ expectedSourceIds: [CHECKED] }),
      observation({ sources: [source("https://www.airindia.com/other")] }),
    );
    expect(checkByName(result, "expected_sources_retrieved").pass).toBe(false);
    expect(checkByName(result, "expected_sources_retrieved").reason).toContain(CHECKED);
    expect(result.pass).toBe(false);
  });
});
