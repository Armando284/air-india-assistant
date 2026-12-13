import { NextResponse } from "next/server";

import {
  chatRequestSchema,
  type ChatSourceReference,
  type FlightResult,
} from "@/features/chat/types";
import {
  orchestrateChatRequest,
  type OrchestratorErrorKind,
} from "@/features/assistant/orchestrator";

const MAX_HISTORY_MESSAGES = 50;

function truncateHistory<T>(messages: T[], max = MAX_HISTORY_MESSAGES): T[] {
  if (messages.length <= max) return messages;
  return messages.slice(messages.length - max);
}

type ErrorBody = {
  ok: false;
  error: string;
  correlationId: string;
};

type SuccessBody = {
  ok: true;
  content: string;
  correlationId: string;
  sources?: ChatSourceReference[];
  flightResults?: FlightResult[];
  truncated?: boolean;
};

function createCorrelationId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function statusForKind(kind: OrchestratorErrorKind): number {
  switch (kind) {
    case "invalid_request":
      return 400;
    case "missing_configuration":
    case "provider_unavailable":
    case "retrieval_unavailable":
    case "flight_search_unavailable":
      return 503;
    case "unexpected_error":
      return 500;
  }
}

function errorResponse(
  kind: OrchestratorErrorKind,
  message: string,
  correlationId: string,
): NextResponse<ErrorBody> {
  return NextResponse.json(
    { ok: false, error: message, correlationId },
    { status: statusForKind(kind), headers: { "Cache-Control": "no-store" } },
  );
}

function logValidationFailure(correlationId: string, outcome: string): void {
  console.warn(JSON.stringify({ correlationId, outcome }));
}

export async function POST(request: Request): Promise<NextResponse> {
  const correlationId = createCorrelationId();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    logValidationFailure(correlationId, "invalid_request");
    return errorResponse(
      "invalid_request",
      "Invalid request body. Please send a valid JSON object.",
      correlationId,
    );
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    logValidationFailure(correlationId, "invalid_request");
    return errorResponse(
      "invalid_request",
      "Invalid request. Please check your message and try again.",
      correlationId,
    );
  }

  const { messages, currentMessage } = parsed.data;

  // Bound the conversation context by truncating the oldest messages first.
  const result = await orchestrateChatRequest({
    messages: truncateHistory(messages),
    currentMessage,
    correlationId,
  });

  if (result.ok) {
    return NextResponse.json(
      {
        ok: true,
        content: result.content,
        correlationId,
        ...(result.truncated ? { truncated: true } : {}),
        ...(result.sources ? { sources: result.sources } : {}),
        ...(result.flightResults ? { flightResults: result.flightResults } : {}),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  return errorResponse(result.kind, result.message, correlationId);
}

// Exported for unit testing without invoking Next.js request handling.
export {
  createCorrelationId,
  errorResponse,
  MAX_HISTORY_MESSAGES,
  statusForKind,
  truncateHistory,
};
export type { ErrorBody, SuccessBody };
