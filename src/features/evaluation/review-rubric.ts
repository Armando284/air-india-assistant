import type { ScoreResult } from "./score-case";
import type { EvalCase } from "./dataset.schema";

export type ReviewRating = "correct" | "incomplete" | "incorrect";

export type ReviewResult = {
  rating: ReviewRating;
  rationale: string;
  modelId?: string;
  temperature?: number;
  modelAssisted: boolean;
};

export type ReviewArtifact = {
  caseId: string;
  category: string;
  deterministicPass: boolean;
  review: ReviewResult | "not-reviewed";
  overallPass: boolean;
  quality: ReviewRating | "not-reviewed";
  correlationId?: string;
};

/**
 * Manual answer-quality review rubric.
 *
 * Applied only to policy answers. Flight-search, conversation, abstention,
 * and malformed answers are judged by deterministic structured checks
 * instead.
 *
 * Ratings:
 *
 * - "correct": The answer fully and accurately addresses the question. It
 *   preserves every qualifier in the expected facts (cabin class, route, fare
 *   brand, dates, units), contains no unsupported details, and agrees with the
 *   cited sources. No invented policy information.
 *
 * - "incomplete": The answer partially addresses the question but omits
 *   qualifiers or expected details, is vague, or is missing expected source
 *   citations. It contains no incorrect claims.
 *
 * - "incorrect": The answer contains wrong facts, unsupported details, or
 *   contradicts the cited sources. It invents policy information (baggage
 *   limits, fees, eligibility conditions, deadlines) not stated in the
 *   evidence.
 *
 * The rubric is advisory: a review result cannot override a deterministic
 * check failure. See `review-scorer.ts`.
 */

export type ReviewedScoreResult = {
  caseId: string;
  category: string;
  deterministic: ScoreResult;
  review: ReviewResult | "not-reviewed";
  overallPass: boolean;
  quality: ReviewRating | "not-reviewed";
  correlationId?: string;
};

/**
 * Returns true only when the case category is eligible for answer-quality
 * review (policy answers).
 */
export function isReviewEligible(caze: EvalCase): boolean {
  return caze.category === "policy";
}
