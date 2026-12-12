import { normalizeText } from "@/features/knowledge/ingestion/normalize";
import type { ChatRequestMessage } from "@/features/chat/types";

/**
 * Interim keyword-based policy detection for the chat path.
 *
 * This is deliberately a small deterministic heuristic: broad enough that
 * policy-flavored questions reach retrieval (and therefore the safe
 * no-answer behavior when the corpus has no coverage) instead of being
 * answered from model memory, while greetings and flight requests stay on
 * the general path. The orchestrator in #19 owns proper intent routing and
 * may replace this module.
 */
const POLICY_PATTERNS: readonly RegExp[] = [
  /baggage/u,
  /luggage/u,
  /suitcase/u,
  /carry[- ]?on/u,
  /power bank/u,
  /check[- ]?in/u,
  /boarding (pass|card)/u,
  /visa/u,
  /passport/u,
  /documents?/u,
  /refund/u,
  /excess (baggage|charge)/u,
  /cancellation polic/u,
  /travel (information|documents|policy|policies)/u,
  /allowance/u,
];

const FOLLOW_UP_MAX_WORDS = 6;

function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

export function isPolicyQuestionText(text: string): boolean {
  const normalized = normalizeText(text).toLowerCase();
  return POLICY_PATTERNS.some((pattern) => pattern.test(normalized));
}

function userMessages(
  messages: readonly ChatRequestMessage[],
): ChatRequestMessage[] {
  return messages.filter((message) => message.role === "user");
}

/**
 * A conversation is in policy mode when the current user message or any
 * earlier user message is a policy question, so short follow-ups ("and for
 * Business class?") stay grounded instead of falling back to model memory.
 */
export function detectPolicyIntent(
  messages: readonly ChatRequestMessage[],
): boolean {
  return userMessages(messages).some((message) =>
    isPolicyQuestionText(message.content),
  );
}

/**
 * Builds the retrieval query from the latest user message. Short follow-ups
 * are prefixed with the previous user message so the vectorized query keeps
 * the topic context; longer self-contained questions are used as-is.
 */
export function buildRetrievalQuery(
  messages: readonly ChatRequestMessage[],
): string {
  const users = userMessages(messages);
  const current = users[users.length - 1]?.content ?? "";
  const previous = users[users.length - 2]?.content;

  if (previous && wordCount(current) <= FOLLOW_UP_MAX_WORDS) {
    return normalizeText(`${previous} ${current}`);
  }

  return normalizeText(current);
}
