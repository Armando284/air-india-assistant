"use client";

import type { ChatMessage } from "@/features/chat/types";

import { ChatShell } from "./chat-shell";

const CHAT_API_URL = "/api/chat";

async function sendMessage(
  message: ChatMessage,
  signal: AbortSignal,
): Promise<
  | { ok: true; content: string }
  | { ok: false; kind: "provider_unavailable" | "error" }
> {
  const response = await fetch(CHAT_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [message],
      currentMessage: message,
    }),
    signal,
  });

  if (!response.ok) {
    const kind = response.status === 503 ? "provider_unavailable" : "error";
    return { ok: false, kind };
  }

  const data = await response.json();

  if (data && (data as { ok?: boolean }).ok === true) {
    return { ok: true, content: (data as { content?: string }).content ?? "" };
  }

  return { ok: false, kind: "error" };
}

export function ChatConnector() {
  return <ChatShell sendMessage={sendMessage} />;
}
