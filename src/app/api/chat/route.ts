import { NextResponse } from "next/server";

import { generateAssistantResponse, type ModelErrorKind } from "@/lib/ai/model";
import {
  chatRequestSchema,
  type ChatSourceReference,
} from "@/features/chat/types";
import {
  buildRetrievalQuery,
  detectPolicyIntent,
} from "@/features/knowledge/retrieval/policy-intent";
import {
  buildEvidenceContext,
  NO_ANSWER_MESSAGE,
  toSourceReferences,
} from "@/features/knowledge/retrieval/grounding";
import {
  WeaviateConfigurationError,
  withWeaviateClient,
} from "@/lib/weaviate/client";
import { createWeaviateKnowledgeRetriever } from "@/lib/weaviate/knowledge-retrieval";

const MAX_HISTORY_MESSAGES = 50;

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
};

function createCorrelationId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function statusForKind(kind: ModelErrorKind): number {
  switch (kind) {
    case "invalid_request":
      return 400;
    case "missing_configuration":
    case "provider_unavailable":
      return 503;
    case "unexpected_error":
      return 500;
  }
}

function errorResponse(
  kind: ModelErrorKind,
  message: string,
  correlationId: string,
): NextResponse<ErrorBody> {
  return NextResponse.json(
    { ok: false, error: message, correlationId },
    { status: statusForKind(kind), headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const correlationId = createCorrelationId();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(
      "invalid_request",
      "Invalid request body. Please send a valid JSON object.",
      correlationId,
    );
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "invalid_request",
      "Invalid request. Please check your message and try again.",
      correlationId,
    );
  }

  const { messages, currentMessage } = parsed.data;

  // Bound the conversation context the server processes.
  if (messages.length > MAX_HISTORY_MESSAGES) {
    return errorResponse(
      "invalid_request",
      "Conversation history is too long. Start a new conversation and try again.",
      correlationId,
    );
  }

  // The current message must be the last user turn for context building.
  const allMessages = [...messages, currentMessage];

  // Policy questions are grounded in retrieved evidence (RAG-001..RAG-010):
  // weak or empty evidence yields a no-answer response instead of a
  // model-memory answer, and retrieval failures are controlled errors.
  // General questions keep the plain generation path and never touch
  // Weaviate.
  if (detectPolicyIntent(allMessages)) {
    let retrieval;
    try {
      retrieval = await withWeaviateClient(async (client) => {
        const retriever = await createWeaviateKnowledgeRetriever(client);
        return retriever.retrieve(buildRetrievalQuery(allMessages));
      });
    } catch (error) {
      const kind: ModelErrorKind =
        error instanceof WeaviateConfigurationError
          ? "missing_configuration"
          : "provider_unavailable";
      return errorResponse(
        kind,
        "The assistant is temporarily unavailable. Please try again in a moment.",
        correlationId,
      );
    }

    if (retrieval.status === "unavailable") {
      return errorResponse(
        "provider_unavailable",
        "The assistant is temporarily unavailable. Please try again in a moment.",
        correlationId,
      );
    }

    if (retrieval.status === "no_evidence") {
      return NextResponse.json(
        { ok: true, content: NO_ANSWER_MESSAGE, correlationId },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const grounded = await generateAssistantResponse({
      messages: allMessages,
      correlationId,
      evidenceContext: buildEvidenceContext(retrieval.chunks),
    });

    if (grounded.ok) {
      return NextResponse.json(
        {
          ok: true,
          content: grounded.content,
          sources: toSourceReferences(retrieval.chunks),
          correlationId,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    return errorResponse(grounded.kind, grounded.message, correlationId);
  }

  const result = await generateAssistantResponse({
    messages: allMessages,
    correlationId,
  });

  if (result.ok) {
    return NextResponse.json(
      { ok: true, content: result.content, correlationId },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  return errorResponse(result.kind, result.message, correlationId);
}

// Exported for unit testing without invoking Next.js request handling.
export { createCorrelationId, errorResponse, statusForKind };
export type { ErrorBody, SuccessBody };
