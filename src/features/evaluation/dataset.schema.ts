import { z } from "zod";

import { chatMessageMetadataSchema, chatRoleSchema } from "@/features/chat/types";

import cabinBaggage from "../../../data/knowledge/cabin-baggage-allowance.json";
import checkedBaggage from "../../../data/knowledge/checked-baggage-allowance.json";
import webCheckIn from "../../../data/knowledge/web-check-in.json";

const KNOWLEDGE_SOURCES = [
  cabinBaggage,
  checkedBaggage,
  webCheckIn,
] as readonly { sourceId: string; url: string }[];

/**
 * Canonical mapping from dataset `expectedSourceIds` to the official Air India
 * source URL. Shared by the quality scorer and the retrieval scorer so both
 * evaluate against the same corpus.
 */
export const SOURCE_ID_TO_URL = new Map(
  KNOWLEDGE_SOURCES.map((source) => [source.sourceId, source.url]),
);

/**
 * Resolves a dataset source id to its official URL, or undefined when the id
 * is not part of the indexed corpus.
 */
export function sourceIdToUrl(sourceId: string): string | undefined {
  return SOURCE_ID_TO_URL.get(sourceId);
}

export const evalCategorySchema = z.enum([
  "policy",
  "flight_search",
  "conversation",
  "abstention",
  "malformed",
]);

export type EvalCategory = z.infer<typeof evalCategorySchema>;

/**
 * One conversation turn inside an evaluation case: prior messages plus the
 * current user message. Content is intentionally unconstrained so malformed
 * cases (for example an empty message) can be represented honestly; the
 * multi-turn test validates conversation cases strictly against
 * chatRequestSchema.
 */
export const evalTurnSchema = z.object({
  id: z.string().trim().min(1),
  role: chatRoleSchema,
  content: z.string(),
  createdAt: z.string().datetime(),
  truncated: z.boolean().optional(),
  metadata: chatMessageMetadataSchema.optional(),
});

export type EvalTurn = z.infer<typeof evalTurnSchema>;

/**
 * Single expected outcome for one evaluation case.
 *
 * Only the fields that apply to a case's category are required; the schema
 * enforces category-specific expectations through refinements so a broken or
 * incomplete case fails `pnpm test`.
 */
export const evalCaseSchema = z
  .object({
    id: z.string().trim().min(1),
    category: evalCategorySchema,
    expectedIntent: z.string().trim().min(1),
    /**
     * Prior conversation messages plus the current user message. The last
     * entry is always the current user turn sent to the chat API.
     */
    turns: z.array(evalTurnSchema).min(1),
    expectAbstention: z.boolean().optional(),
    /**
     * Stable no-answer or redirect behavior the assistant must exhibit.
     * Required when expectAbstention is true.
     */
    abstentionBehavior: z.string().trim().min(1).optional(),
    requiredFacts: z.array(z.string().trim().min(1)).optional(),
    forbiddenClaims: z.array(z.string().trim().min(1)).optional(),
    expectedSourceIds: z.array(z.string().trim().min(1)).optional(),
    expectedFlightNumbers: z.array(z.string().trim().min(1)).optional(),
    expectNoFlights: z.boolean().optional(),
    /**
     * Expected HTTP status for malformed or incomplete requests.
     */
    expectHttpStatus: z.number().int().optional(),
  })
  .strict()
  .refine(
    (c) => {
      if (c.expectAbstention === true) {
        return c.abstentionBehavior != null && c.abstentionBehavior.length > 0;
      }
      return true;
    },
    {
      message: "abstentionBehavior is required when expectAbstention is true",
      path: ["abstentionBehavior"],
    },
  )
  .refine(
    (c) => {
      if (c.category === "malformed") {
        return c.expectHttpStatus != null;
      }
      return true;
    },
    {
      message: "expectHttpStatus is required for malformed cases",
      path: ["expectHttpStatus"],
    },
  )
  .refine(
    (c) => {
      if (c.category === "flight_search" && c.expectAbstention !== true) {
        return (
          (c.expectedFlightNumbers?.length ?? 0) > 0 ||
          c.expectNoFlights === true
        );
      }
      return true;
    },
    {
      message:
        "flight_search cases need expectedFlightNumbers or expectNoFlights unless abstaining",
      path: ["expectedFlightNumbers"],
    },
  )
  .refine(
    (c) => {
      if (c.category === "policy") {
        return (
          (c.expectedSourceIds?.length ?? 0) > 0 &&
          (c.requiredFacts?.length ?? 0) > 0
        );
      }
      return true;
    },
    {
      message:
        "policy cases need expectedSourceIds and requiredFacts",
      path: ["expectedSourceIds"],
    },
  );

export type EvalCase = z.infer<typeof evalCaseSchema>;

export const evalDatasetSchema = z.object({
  version: z.string().trim().min(1),
  cases: z.array(evalCaseSchema).min(1),
});

export type EvalDataset = z.infer<typeof evalDatasetSchema>;
