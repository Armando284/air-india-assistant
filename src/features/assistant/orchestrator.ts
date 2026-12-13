import type {
  ChatRequestMessage,
  ChatSourceReference,
  FlightResult,
} from "@/features/chat/types";
import {
  buildEvidenceContext,
  NO_ANSWER_MESSAGE,
  toSourceReferences,
} from "@/features/knowledge/retrieval/grounding";
import { buildRetrievalQuery } from "@/features/knowledge/retrieval/policy-intent";
import type { RetrievalResult } from "@/features/knowledge/retrieval/types";
import {
  parseFlightSearchInput,
  resolveFlightFollowUp,
  searchFlights,
  type ResolvedFlightSearch,
} from "@/features/flights/flight-search";
import {
  generateAssistantResponse,
  type ModelResult,
} from "@/lib/ai/model";
import {
  WeaviateConfigurationError,
  withWeaviateClient,
} from "@/lib/weaviate/client";
import { createWeaviateKnowledgeRetriever } from "@/lib/weaviate/knowledge-retrieval";

import { classifyIntent, latestFlightResults, type IntentKind } from "./intent";
import {
  buildClarificationMessage,
  formatAmbiguousFollowUp,
  formatFlightDetail,
  formatFlightResults,
  formatNoFlightResults,
  formatUnmatchedFollowUp,
  UNSUPPORTED_MESSAGE,
} from "./prompts";

export type OrchestratorErrorKind =
  | "invalid_request"
  | "missing_configuration"
  | "provider_unavailable"
  | "retrieval_unavailable"
  | "flight_search_unavailable"
  | "unexpected_error";

export type OrchestratorResult =
  | {
      ok: true;
      content: string;
      intent: IntentKind;
      sources?: ChatSourceReference[];
      flightResults?: FlightResult[];
      truncated?: boolean;
    }
  | { ok: false; kind: OrchestratorErrorKind; message: string; intent?: IntentKind };

export type OrchestratorLogEntry = {
  correlationId: string;
  intent?: IntentKind;
  outcome: string;
};

export type OrchestratorDeps = {
  generate: (options: Parameters<typeof generateAssistantResponse>[0]) => Promise<ModelResult>;
  retrieve: (query: string) => Promise<RetrievalResult>;
  parseFlightSearch: (
    raw: unknown,
    now: Date,
  ) => ReturnType<typeof parseFlightSearchInput>;
  search: (query: ResolvedFlightSearch, now: Date) => FlightResult[];
  now: () => Date;
  log: (entry: OrchestratorLogEntry) => void;
  logError: (entry: OrchestratorLogEntry & { errorName: string }) => void;
};

const UNAVAILABLE_MESSAGE =
  "The assistant is temporarily unavailable. Please try again in a moment.";

async function defaultRetrieve(query: string): Promise<RetrievalResult> {
  return withWeaviateClient(async (client) => {
    const retriever = await createWeaviateKnowledgeRetriever(client);
    return retriever.retrieve(query);
  });
}

export const defaultOrchestratorDeps: OrchestratorDeps = {
  generate: generateAssistantResponse,
  retrieve: defaultRetrieve,
  parseFlightSearch: parseFlightSearchInput,
  search: searchFlights,
  now: () => new Date(),
  log: (entry) => {
    console.info(JSON.stringify(entry));
  },
  logError: (entry) => {
    console.warn(JSON.stringify(entry));
  },
};

function modelErrorResult(
  result: Extract<ModelResult, { ok: false }>,
  intent: IntentKind,
): OrchestratorResult {
  return { ok: false, kind: result.kind, message: result.message, intent };
}

async function handlePolicy(
  messages: ChatRequestMessage[],
  correlationId: string,
  deps: OrchestratorDeps,
): Promise<OrchestratorResult> {
  let retrieval: RetrievalResult;
  try {
    retrieval = await deps.retrieve(buildRetrievalQuery(messages));
  } catch (error) {
    const kind: OrchestratorErrorKind =
      error instanceof WeaviateConfigurationError
        ? "missing_configuration"
        : "retrieval_unavailable";
    deps.logError({
      correlationId,
      intent: "policy",
      outcome: kind,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return { ok: false, kind, message: UNAVAILABLE_MESSAGE, intent: "policy" };
  }

  if (retrieval.status === "unavailable") {
    deps.logError({
      correlationId,
      intent: "policy",
      outcome: "retrieval_unavailable",
      errorName: retrieval.reason,
    });
    return {
      ok: false,
      kind: "retrieval_unavailable",
      message: UNAVAILABLE_MESSAGE,
      intent: "policy",
    };
  }

  if (retrieval.status === "no_evidence") {
    return { ok: true, content: NO_ANSWER_MESSAGE, intent: "policy" };
  }

  const grounded = await deps.generate({
    messages,
    correlationId,
    evidenceContext: buildEvidenceContext(retrieval.chunks),
  });

  if (!grounded.ok) {
    return modelErrorResult(grounded, "policy");
  }

  return {
    ok: true,
    content: grounded.content,
    intent: "policy",
    ...(grounded.truncated ? { truncated: true } : {}),
    sources: toSourceReferences(retrieval.chunks),
  };
}

function handleFlightSearch(
  rawInput: { origin?: string; destination?: string; departureDate?: string },
  correlationId: string,
  deps: OrchestratorDeps,
): OrchestratorResult {
  const now = deps.now();
  const parsed = deps.parseFlightSearch(rawInput, now);

  if (!parsed.ok) {
    return {
      ok: true,
      content: buildClarificationMessage(parsed.issues),
      intent: "flight_search",
    };
  }

  let results: FlightResult[];
  try {
    results = deps.search(parsed.query, now);
  } catch (error) {
    deps.logError({
      correlationId,
      intent: "flight_search",
      outcome: "flight_search_unavailable",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      kind: "flight_search_unavailable",
      message: UNAVAILABLE_MESSAGE,
      intent: "flight_search",
    };
  }

  return {
    ok: true,
    content:
      results.length > 0
        ? formatFlightResults(parsed.query, results)
        : formatNoFlightResults(parsed.query),
    intent: "flight_search",
    flightResults: results,
  };
}

function handleFollowUp(
  messages: ChatRequestMessage[],
  reference: Parameters<typeof resolveFlightFollowUp>[1],
): OrchestratorResult {
  const results = latestFlightResults(messages);
  const resolution = resolveFlightFollowUp(results, reference);

  const preserved = results.length > 0 ? { flightResults: results } : {};

  switch (resolution.status) {
    case "resolved":
      return {
        ok: true,
        content: formatFlightDetail(resolution.flight),
        intent: "follow_up",
        ...preserved,
      };
    case "ambiguous":
      return {
        ok: true,
        content: formatAmbiguousFollowUp(resolution.matches),
        intent: "follow_up",
        ...preserved,
      };
    case "none":
      return {
        ok: true,
        content: formatUnmatchedFollowUp(results),
        intent: "follow_up",
        ...preserved,
      };
  }
}

export type OrchestrateInput = {
  /** Prior validated transcript (may include assistant metadata). */
  messages: ChatRequestMessage[];
  /** Current user message, appended by the orchestrator. */
  currentMessage: ChatRequestMessage;
  correlationId: string;
};

/**
 * Server-side chat orchestrator (ORCHESTRATION-001..010): classifies intent
 * deterministically, routes policy questions to RAG, flight searches to the
 * mock search, follow-ups to structured conversation state, and general
 * questions to the LLM. Failures map to controlled error categories and are
 * logged with the correlation id; no failure fabricates an answer.
 */
export async function orchestrateChatRequest(
  input: OrchestrateInput,
  deps: OrchestratorDeps = defaultOrchestratorDeps,
): Promise<OrchestratorResult> {
  const { correlationId } = input;
  const allMessages = [...input.messages, input.currentMessage];

  try {
    const decision = classifyIntent(allMessages);
    let result: OrchestratorResult;

    switch (decision.kind) {
      case "unsupported":
        result = { ok: true, content: UNSUPPORTED_MESSAGE, intent: "unsupported" };
        break;
      case "follow_up":
        result = handleFollowUp(allMessages, decision.reference);
        break;
      case "flight_search":
        result = handleFlightSearch(decision.rawInput, correlationId, deps);
        break;
      case "policy":
        result = await handlePolicy(allMessages, correlationId, deps);
        break;
      case "general": {
        const generated = await deps.generate({
          messages: allMessages,
          correlationId,
        });
        result = generated.ok
          ? {
              ok: true,
              content: generated.content,
              intent: "general",
              ...(generated.truncated ? { truncated: true } : {}),
            }
          : modelErrorResult(generated, "general");
        break;
      }
    }

    deps.log({
      correlationId,
      intent: result.intent,
      outcome: result.ok ? "success" : result.kind,
    });
    return result;
  } catch (error) {
    deps.logError({
      correlationId,
      outcome: "unexpected_error",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return {
      ok: false,
      kind: "unexpected_error",
      message: "The assistant returned an empty response. Please try again.",
    };
  }
}
