import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";

import { getServerEnv } from "@/lib/env";
import type { ChatRequestMessage } from "@/features/chat/types";

import type { EvalCase } from "./dataset.schema";
import type { ReviewRating, ReviewResult } from "./review-rubric";

/**
 * Pinned model and temperature for the model-assisted answer-quality judge.
 * These are recorded in the review report only when the judge actually ran.
 */
export const JUDGE_MODEL = "openai/gpt-oss-20b";
export const JUDGE_TEMPERATURE = 0.2;

export type JudgeConfig = {
  /** The judge is off unless this flag is explicitly true. */
  enabled: boolean;
};

const SYSTEM_PROMPT = `You are an answer-quality reviewer for an Air India demo assistant. Review the assistant's answer to a user question and assign one of three ratings:

- "correct": The answer fully and accurately addresses the question, preserves all qualifiers (cabin class, route, fare brand, dates, units), contains no unsupported details, and agrees with cited sources.
- "incomplete": The answer partially addresses the question but omits qualifiers or expected details, is vague, or is missing expected source citations. It contains no incorrect claims.
- "incorrect": The answer contains wrong facts, unsupported details, or contradicts cited sources. It invents policy information not stated in the evidence.

Reply with exactly one line in the format:
RATING: <correct|incomplete|incorrect>
REASON: <one sentence rationale>

Do not add any other text.`;

function buildReviewPrompt(caze: EvalCase, answer: string): string {
  const expectedFacts = caze.requiredFacts ?? [];
  const expectedSources = caze.expectedSourceIds ?? [];
  return `User question: ${caze.turns[caze.turns.length - 1].content}

Assistant answer: ${answer}

Expected facts to verify: ${expectedFacts.join(", ") || "(none)"}
Expected source ids: ${expectedSources.join(", ") || "(none)"}

Review the assistant's answer and assign a rating.`;
}

function parseRating(text: string): ReviewRating | null {
  const ratingMatch = /^RATING:\s*(correct|incomplete|incorrect)\b/ium.exec(text);
  if (!ratingMatch) {
    return null;
  }
  return ratingMatch[1] as ReviewRating;
}

function parseReason(text: string): string {
  const reasonMatch = /^REASON:\s*(.+)$/ium.exec(text);
  return reasonMatch ? reasonMatch[1].trim() : "No rationale provided.";
}

/**
 * Model-assisted answer-quality judge.
 *
 * Separate module from `generateAssistantResponse` in `src/lib/ai/model.ts`.
 * Off unless `config.enabled` is true (explicit flag). Skips cleanly when no
 * GROQ_API_KEY is configured. Pinned to JUDGE_MODEL and JUDGE_TEMPERATURE,
 * which are recorded in the report only when the judge actually ran.
 * Labeled modelAssisted so results are never treated as ground truth.
 */
export class AnswerReviewJudge {
  constructor(private config: JudgeConfig) {}

  async review(caze: EvalCase, answer: string): Promise<ReviewResult | null> {
    if (!this.config.enabled) {
      return null;
    }

    // Skip cleanly when no Groq API key is configured.
    let env;
    try {
      env = getServerEnv();
    } catch {
      return null;
    }
    void env;

    let result;
    try {
      result = await generateText({
        model: groq(JUDGE_MODEL),
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildReviewPrompt(caze, answer) }],
        temperature: JUDGE_TEMPERATURE,
        maxOutputTokens: 512,
      });
    } catch {
      return null;
    }

    const content = (result.text ?? "").trim();
    const rating = parseRating(content);
    if (!rating) {
      return null;
    }

    return {
      rating,
      rationale: parseReason(content),
      modelId: JUDGE_MODEL,
      temperature: JUDGE_TEMPERATURE,
      modelAssisted: true,
    };
  }
}

/**
 * Builds ChatRequestMessage-shaped input for the judge from a case transcript.
 * Not used by the chat orchestrator.
 */
export function judgeMessages(caze: EvalCase): ChatRequestMessage[] {
  return caze.turns.map((turn) => ({
    id: turn.id,
    role: turn.role,
    content: turn.content,
    createdAt: turn.createdAt,
    ...(turn.truncated ? { truncated: turn.truncated } : {}),
    ...(turn.metadata ? { metadata: turn.metadata } : {}),
  }));
}
