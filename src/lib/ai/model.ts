import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";

import { getServerEnv } from "@/lib/env";
import type { ChatRequestMessage } from "@/features/chat/types";

import { DEFAULT_GROQ_MODEL } from "./model-config";

export { DEFAULT_GROQ_MODEL };

export type ModelErrorKind =
  | "invalid_request"
  | "missing_configuration"
  | "provider_unavailable"
  | "unexpected_error";

export type ModelResult =
  | { ok: true; content: string; truncated?: boolean }
  | { ok: false; kind: ModelErrorKind; message: string };

export type GenerateAssistantResponseOptions = {
  messages: ChatRequestMessage[];
  correlationId: string;
  /**
   * Server-built grounding context (retrieved evidence plus its handling
   * rules). When present, it is appended to the system prompt so policy
   * answers are grounded in retrieved evidence instead of model memory.
   */
  evidenceContext?: string;
};

const SYSTEM_PROMPT = `You are an Air India-inspired assistant for a public demo. You are helpful, concise, and professional.

You help visitors with Air India airline policies, services, and general flight information.

You are not an official Air India employee or production system, and you cannot book, modify, or cancel tickets. Never claim you can.

Only answer policy questions using information you can justify; do not invent baggage limits, fees, eligibility conditions, deadlines, flight numbers, prices, or availability. If you do not have enough information, say so and ask only for the missing details rather than guessing. Politely redirect requests outside your scope.`;

// Model messages only carry role and content; id and createdAt are bookkeeping.
function toModelMessages(messages: ChatRequestMessage[]) {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

function missingConfiguration(): ModelResult {
  return {
    ok: false,
    kind: "missing_configuration",
    message: "The assistant is temporarily unavailable. Please try again later.",
  };
}

function providerUnavailable(): ModelResult {
  return {
    ok: false,
    kind: "provider_unavailable",
    message: "The assistant is temporarily unavailable. Please try again in a moment.",
  };
}

function unexpectedError(): ModelResult {
  return {
    ok: false,
    kind: "unexpected_error",
    message: "The assistant returned an empty response. Please try again.",
  };
}

export async function generateAssistantResponse(
  options: GenerateAssistantResponseOptions,
): Promise<ModelResult> {
  const { messages, evidenceContext } = options;

  try {
    // Validates all required server configuration without exposing values.
    getServerEnv();
  } catch {
    return missingConfiguration();
  }

  try {
    const systemPrompt = evidenceContext
      ? `${SYSTEM_PROMPT}\n\n${evidenceContext}`
      : SYSTEM_PROMPT;

    const result = await generateText({
      model: groq(DEFAULT_GROQ_MODEL),
      system: systemPrompt,
      messages: toModelMessages(messages),
      maxOutputTokens: 1024,
    });

    const content = (result.text ?? "").trim();
    if (content.length === 0) {
      return unexpectedError();
    }

    const truncated =
      result.finishReason === "length" || result.finishReason === "interrupted";
    return { ok: true, content, ...(truncated ? { truncated } : {}) };
  } catch {
    // Groq SDK failures (auth, rate limit, network, model error) are surfaced
    // to the UI as provider-unavailable so a retry is offered. No internals
    // or credentials are returned to the client.
    return providerUnavailable();
  }
}
