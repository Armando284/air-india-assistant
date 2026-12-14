import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { scoreCase } from "./score-case";
import type { ObservedResult } from "./score-case";
import type { EvalCase } from "./dataset.schema";

import { AnswerReviewJudge, type JudgeConfig } from "./judge";
import {
  isReviewEligible,
  type ReviewedScoreResult,
  type ReviewResult,
  type ReviewArtifact,
} from "./review-rubric";

const REVIEW_ARTIFACT_PATH = join(process.cwd(), "output", "eval-review.json");

/**
 * Combines deterministic scoring with an optional model-assisted review.
 *
 * Deterministic checks are the gate for pass/fail: a deterministic failure
 * remains a failure even if the reviewer marks the prose as correct. The
 * reviewer is advisory and labeled model-assisted, never ground truth.
 *
 * When no judge is provided (default path), quality is "not-reviewed" and no
 * model client is called, keeping `pnpm test` deterministic.
 */
export async function scoreCaseWithReview(
  caze: EvalCase,
  observed: ObservedResult,
  judge: AnswerReviewJudge | null,
): Promise<ReviewedScoreResult> {
  const deterministic = scoreCase(caze, observed);

  let review: ReviewResult | "not-reviewed" = "not-reviewed";

  if (judge && isReviewEligible(caze)) {
    const reviewResult = await judge.review(caze, observed.content ?? "");
    if (reviewResult) {
      review = reviewResult;
    }
  }

  // Deterministic failure cannot be overridden by a reviewer marking the
  // prose as correct. Deterministic pass is the gate for overallPass.
  const overallPass = deterministic.pass;

  const quality: ReviewResult["rating"] | "not-reviewed" =
    review === "not-reviewed" ? "not-reviewed" : review.rating;

  return {
    caseId: caze.id,
    category: caze.category,
    deterministic,
    review,
    overallPass,
    quality,
    correlationId: observed.correlationId,
  };
}

/**
 * Writes the review artifact to output/eval-review.json when review results
 * exist. The dashboard can display the file when present and must omit it
 * when absent. No file is written when there is nothing to record.
 */
export function writeReviewArtifact(results: readonly ReviewedScoreResult[]): void {
  const artifacts: ReviewArtifact[] = results.map((result) => ({
    caseId: result.caseId,
    category: result.category,
    deterministicPass: result.deterministic.pass,
    review: result.review,
    overallPass: result.overallPass,
    quality: result.quality,
    correlationId: result.correlationId,
  }));

  const dir = join(process.cwd(), "output");
  mkdirSync(dir, { recursive: true });
  writeFileSync(REVIEW_ARTIFACT_PATH, JSON.stringify(artifacts, null, 2) + "\n");
}

export type { JudgeConfig };
