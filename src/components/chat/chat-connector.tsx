"use client";

import {
  chatSourceReferenceSchema,
  flightResultSchema,
  type ChatSourceReference,
  type FlightResult,
} from "@/features/chat/types";

import { ChatShell, type ChatSendMessage } from "./chat-shell";

const CHAT_API_URL = "/api/chat";

function parseSources(data: unknown): ChatSourceReference[] | undefined {
  if (!data || typeof data !== "object" || !("sources" in data)) {
    return undefined;
  }

  const parsed = chatSourceReferenceSchema
    .array()
    .safeParse((data as { sources?: unknown }).sources);

  return parsed.success ? parsed.data : undefined;
}

function parseFlightResults(data: unknown): FlightResult[] | undefined {
  if (!data || typeof data !== "object" || !("flightResults" in data)) {
    return undefined;
  }

  const parsed = flightResultSchema
    .array()
    .safeParse((data as { flightResults?: unknown }).flightResults);

  return parsed.success ? parsed.data : undefined;
}

const sendMessage: ChatSendMessage = async (request, signal) => {
  const response = await fetch(CHAT_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: request.messages,
      currentMessage: request.currentMessage,
    }),
    signal,
  });

  if (!response.ok) {
    const kind = response.status === 503 ? "provider_unavailable" : "error";
    return { ok: false, kind };
  }

  const data = await response.json();

  if (data && (data as { ok?: boolean }).ok === true) {
    return {
      ok: true,
      content: (data as { content?: string }).content ?? "",
      sources: parseSources(data),
      flightResults: parseFlightResults(data),
    };
  }

  return { ok: false, kind: "error" };
};

export function ChatConnector() {
  return <ChatShell sendMessage={sendMessage} />;
}
