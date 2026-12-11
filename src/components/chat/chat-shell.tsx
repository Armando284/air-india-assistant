"use client";

import { useRef, useState } from "react";

import type { ChatMessage } from "@/features/chat/types";

const SUGGESTED_PROMPTS = [
  "What is the cabin baggage allowance?",
  "Find flights from Delhi to Mumbai tomorrow.",
  "What documents do I need for international travel?",
] as const;

type UiState = "empty" | "ready" | "submitting" | "streaming" | "complete" | "error";

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <li className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
          isUser
            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
            : "border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
        }`}
      >
        <p className="mb-1 text-[11px] font-medium uppercase tracking-wide opacity-70">
          {isUser ? "You" : "Assistant"}
        </p>
        {/* Render as text only (no HTML) for safety. */}
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
      </div>
    </li>
  );
}

export function ChatShell() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [uiState, setUiState] = useState<UiState>("empty");
  const [error, setError] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const isSubmitting = uiState === "submitting" || uiState === "streaming";

  function submitMessage(raw: string) {
    const content = raw.trim();
    if (!content || isSubmitting) return;

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setError(null);
    setUiState("submitting");

    // Temporary local fallback until chat API/orchestrator is implemented (issues #13/#19).
    window.setTimeout(() => {
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content:
          "The chat service is not connected yet. This demo UI confirms message flow and safe rendering; policy/flight answers will be enabled in upcoming issues.",
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setUiState("complete");
    }, 300);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submitMessage(input);
  }

  function onComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    submitMessage(input);
  }

  function onSuggestionSelect(prompt: string) {
    setInput(prompt);
    setUiState((prev) => (prev === "empty" ? "ready" : prev));
    composerRef.current?.focus();
  }

  return (
    <section className="flex w-full max-w-3xl flex-col rounded-3xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="border-b border-zinc-200 px-6 py-5 dark:border-zinc-800">
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Air India Assistant (Demo)</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          How can I help you today?
        </h2>
      </div>

      <div className="min-h-[320px] px-6 py-5">
        {messages.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Ask about airline policies, flight information, or travel help. This is an unofficial demo and does not provide booking actions.
            </p>
            <div className="flex flex-wrap gap-2" aria-label="Suggested prompts">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSuggestionSelect(prompt)}
                  className="rounded-full border border-zinc-300 bg-white px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Conversation transcript">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </ul>
        )}

        {isSubmitting ? (
          <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400" role="status" aria-live="polite">
            Assistant is preparing a response...
          </p>
        ) : null}
        {uiState === "error" && error ? (
          <p className="mt-4 text-sm text-rose-700 dark:text-rose-300" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <form onSubmit={onSubmit} className="border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <label htmlFor="chat-message" className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Message
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <textarea
            id="chat-message"
            ref={composerRef}
            name="message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onComposerKeyDown}
            rows={3}
            aria-label="Message"
            placeholder="Ask a question..."
            className="min-h-[88px] w-full min-w-0 flex-1 resize-y rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:ring-zinc-600"
          />
          <button
            type="submit"
            disabled={isSubmitting || input.trim().length === 0}
            aria-label="Send message"
            className="inline-flex h-11 w-full shrink-0 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:focus-visible:outline-zinc-100 sm:w-auto"
          >
            {isSubmitting ? "Sending..." : "Send"}
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-500">Enter to send, Shift+Enter for a new line.</p>
      </form>
    </section>
  );
}
