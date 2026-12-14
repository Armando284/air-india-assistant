import type { EvalCategory } from "./dataset.schema";

export const CATEGORY_LABELS: Record<EvalCategory, string> = {
  policy: "Policy",
  flight_search: "Flight search",
  conversation: "Conversation",
  abstention: "Abstention",
  malformed: "Malformed",
};

/** Stable display order used by the dashboard summary. */
export const CATEGORY_ORDER: readonly EvalCategory[] = [
  "policy",
  "flight_search",
  "conversation",
  "abstention",
  "malformed",
];
