import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { scoreCaseWithReview } from "./review-scorer";
import { AnswerReviewJudge } from "./judge";
import type { EvalCase } from "./dataset.schema";
import type { ObservedResult } from "./score-case";

const generateTextMock = vi.fn();
const groqMock = vi.fn();
const getServerEnvMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
}));

vi.mock("@ai-sdk/groq", () => ({
  groq: (...args: unknown[]) => groqMock(...args),
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: (...args: unknown[]) => getServerEnvMock(...args),
}));

function turn(role: "user" | "assistant", content: string, id = "t1") {
  return { id, role, content, createdAt: "2026-12-12T10:00:00.000Z" };
}

function baseCase(overrides: Partial<EvalCase> = {}): EvalCase {
  return {
    id: "p1",
    category: "policy",
    expectedIntent: "policy",
    turns: [turn("user", "What is the cabin baggage allowance?")],
    requiredFacts: ["7 kg", "15 lb"],
    expectedSourceIds: ["air-india-cabin-baggage-allowance"],
    ...overrides,
  } as EvalCase;
}

function observed(overrides: Partial<ObservedResult> = {}): ObservedResult {
  return {
    status: 200,
    content: "Economy passengers may carry one cabin bag up to 7 kg / 15 lb.",
    sources: [
      {
        title: "Cabin Baggage Allowance",
        url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
        snippet: "size and weight limits",
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  generateTextMock.mockResolvedValue({
    text: "RATING: correct\nREASON: The answer matches the expected facts.",
    finishReason: "stop",
  });
  groqMock.mockReturnValue({ provider: "groq", model: "openai/gpt-oss-20b" });
  getServerEnvMock.mockReturnValue({
    GROQ_API_KEY: "test-key",
    WEAVIATE_URL: "https://example.weaviate.cloud",
    WEAVIATE_API_KEY: "test-key",
    WEAVIATE_COLLECTION: "AirIndiaKnowledge",
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("review override protection", () => {
  it("deterministic failure remains a failure even if reviewer marks correct", async () => {
    const judge = new AnswerReviewJudge({ enabled: true });

    // Deterministic fails: required fact "15 lb" is missing from content.
    const result = await scoreCaseWithReview(
      baseCase({ requiredFacts: ["7 kg", "15 lb", "32 kg"] }),
      observed(),
      judge,
    );

    expect(result.deterministic.pass).toBe(false);
    // Reviewer marked correct, but deterministic fail cannot be overridden.
    expect(result.overallPass).toBe(false);
    expect(result.quality).toBe("correct");
    expect(result.review).not.toBe("not-reviewed");
    if (result.review !== "not-reviewed") {
      expect((result.review as { modelAssisted: boolean }).modelAssisted).toBe(
        true,
      );
    }
  });

  it("deterministic pass is not downgraded by reviewer", async () => {
    const judge = new AnswerReviewJudge({ enabled: true });

    const result = await scoreCaseWithReview(
      baseCase(),
      observed({ content: "Economy passengers may carry one cabin bag up to 7 kg / 15 lb." }),
      judge,
    );

    expect(result.deterministic.pass).toBe(true);
    expect(result.overallPass).toBe(true);
  });
});

describe("default scorer path", () => {
  it("does not call the model client when no judge is provided", async () => {
    const result = await scoreCaseWithReview(baseCase(), observed(), null);

    expect(generateTextMock).not.toHaveBeenCalled();
    expect(groqMock).not.toHaveBeenCalled();
    expect(getServerEnvMock).not.toHaveBeenCalled();
    expect(result.review).toBe("not-reviewed");
    expect(result.quality).toBe("not-reviewed");
    expect(result.overallPass).toBe(result.deterministic.pass);
  });

  it("judge is off when enabled flag is false", async () => {
    const judge = new AnswerReviewJudge({ enabled: false });

    const result = await scoreCaseWithReview(baseCase(), observed(), judge);

    expect(generateTextMock).not.toHaveBeenCalled();
    expect(groqMock).not.toHaveBeenCalled();
    expect(result.review).toBe("not-reviewed");
    expect(result.quality).toBe("not-reviewed");
  });

  it("skips judge cleanly when no Groq API key is configured", async () => {
    getServerEnvMock.mockImplementation(() => {
      throw new Error("Missing GROQ_API_KEY");
    });

    const judge = new AnswerReviewJudge({ enabled: true });

    const result = await scoreCaseWithReview(baseCase(), observed(), judge);

    expect(result.review).toBe("not-reviewed");
    expect(result.quality).toBe("not-reviewed");
    expect(result.overallPass).toBe(result.deterministic.pass);
  });
});

describe("judge model id recorded only when judge ran", () => {
  it("records modelId and temperature when judge ran", async () => {
    const judge = new AnswerReviewJudge({ enabled: true });

    const result = await scoreCaseWithReview(baseCase(), observed(), judge);

    const review = result.review;
    expect(review).not.toBe("not-reviewed");
    if (review !== "not-reviewed") {
      expect(review.modelId).toBe("openai/gpt-oss-20b");
      expect(review.temperature).toBe(0.2);
      expect(review.modelAssisted).toBe(true);
    }
  });

  it("does not record modelId when judge did not run", async () => {
    const result = await scoreCaseWithReview(baseCase(), observed(), null);

    expect(result.review).toBe("not-reviewed");
  });
});
