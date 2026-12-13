"use client";

import { useRef, useState } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { MockFlightDataLabel } from "@/components/demo-disclosure";
import type {
  ChatMessage,
  ChatSourceReference,
  FlightResult,
} from "@/features/chat/types";

const SUGGESTED_PROMPTS = [
  "What is the cabin baggage allowance?",
  "Find flights from Delhi to Mumbai tomorrow.",
  "What documents do I need for international travel?",
] as const;

type UiState =
  | "empty"
  | "ready"
  | "submitting"
  | "streaming"
  | "complete"
  | "error"
  | "provider_unavailable";

type SendResult =
  | {
      ok: true;
      content: string;
      sources?: ChatSourceReference[];
      flightResults?: FlightResult[];
      truncated?: boolean;
    }
  | { ok: false; kind: "provider_unavailable" | "error" };

export type ChatSendMessage = (
  request: { messages: ChatMessage[]; currentMessage: ChatMessage },
  signal: AbortSignal,
) => Promise<SendResult>;

type ChatShellProps = {
  sendMessage?: ChatSendMessage;
};

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const defaultSendMessage: ChatSendMessage = async (_request, signal) => {
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(resolve, 300);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timeout);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
  return { ok: false, kind: "provider_unavailable" };
};

const remarkPlugins = [remarkGfm];

const allowedMarkdownElements = [
  "a",
  "blockquote",
  "br",
  "code",
  "del",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
  "li",
  "ol",
  "p",
  "pre",
  "strong",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
];

function safeMarkdownUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : "";
}

const markdownComponents: Components = {
  a({ href, children }) {
    if (!href) {
      return <span>{children}</span>;
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="my-2 w-full overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-xs [&_td]:border [&_td]:border-zinc-200 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top [&_th]:border [&_th]:border-zinc-200 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:align-top [&_th]:font-semibold dark:[&_td]:border-zinc-700 dark:[&_th]:border-zinc-700">
        <table>{children}</table>
      </div>
    );
  },
};

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const flightResults = message.metadata?.flightResults;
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
        {isUser ? (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        ) : (
          <div className="space-y-2 break-words text-sm leading-6 [&_a]:font-medium [&_a]:text-sky-700 [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 [&_blockquote]:pl-3 [&_blockquote]:text-zinc-600 [&_code]:rounded [&_code]:bg-zinc-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em] [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h4]:mt-2 [&_h4]:text-sm [&_h4]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-100 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 dark:[&_a]:text-sky-300 dark:[&_blockquote]:border-zinc-700 dark:[&_blockquote]:text-zinc-400 dark:[&_code]:bg-zinc-900 dark:[&_pre]:bg-zinc-900">
            <Markdown
              remarkPlugins={remarkPlugins}
              allowedElements={allowedMarkdownElements}
              urlTransform={safeMarkdownUrl}
              components={markdownComponents}
            >
              {message.content}
            </Markdown>
          </div>
        )}
        {!isUser && flightResults?.length ? (
          <div className="mt-3 border-t border-zinc-200 pt-2 dark:border-zinc-700">
            <MockFlightDataLabel />
            <ul className="mt-2 space-y-1">
              {flightResults.map((flight) => (
                <li key={flight.id} className="break-words">
                  {flight.flightNumber} · {flight.origin} → {flight.destination} ·{" "}
                  {flight.departureTime.slice(11, 16)}
                  {flight.priceLabel ? ` · ${flight.priceLabel}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!isUser && message.metadata?.sources?.length ? (
          <div className="mt-3 border-t border-zinc-200 pt-2 dark:border-zinc-700">
            <p className="text-[11px] font-medium uppercase tracking-wide opacity-70">
              Sources
            </p>
            <ul className="mt-1 space-y-1">
              {message.metadata.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-700 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-sky-300 dark:focus-visible:outline-zinc-100"
                  >
                    {source.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!isUser && message.truncated ? (
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            The assistant response was shortened due to length limits. Ask a follow-up for more details.
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function ChatShell({ sendMessage = defaultSendMessage }: ChatShellProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [uiState, setUiState] = useState<UiState>("empty");
  const [error, setError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<ChatMessage | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const requestControllerRef = useRef<AbortController | null>(null);

  const isSubmitting = uiState === "submitting" || uiState === "streaming";
  const canRetry = (uiState === "error" || uiState === "provider_unavailable") && pendingMessage !== null;
  const hasConversation = messages.length > 0 || input.trim().length > 0 || pendingMessage !== null;

  async function requestAssistantResponse(userMessage: ChatMessage) {
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    setPendingMessage(userMessage);
    setError(null);
    setUiState("submitting");

    try {
      // Exclude the current message itself: on retry it is already in the
      // transcript, and the server appends currentMessage to the history.
      const priorMessages = messages.filter((message) => message.id !== userMessage.id);
      const result = await sendMessage(
        { messages: priorMessages, currentMessage: userMessage },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      if (result.ok) {
        const assistantMessage: ChatMessage = {
          id: createId(),
          role: "assistant",
          content: result.content,
          createdAt: new Date().toISOString(),
          ...(result.truncated ? { truncated: true } : {}),
          ...(result.sources?.length || result.flightResults?.length
            ? {
                metadata: {
                  ...(result.sources?.length
                    ? { sources: result.sources }
                    : {}),
                  ...(result.flightResults?.length
                    ? { flightResults: result.flightResults }
                    : {}),
                },
              }
            : {}),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        setPendingMessage(null);
        setUiState("complete");
        return;
      }

      if (result.kind === "provider_unavailable") {
        setUiState("provider_unavailable");
        setError("The assistant is temporarily unavailable right now. Please try again in a moment.");
        return;
      }

      setUiState("error");
      setError("Something went wrong while sending your message. Please try again.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setUiState("error");
      setError("Something went wrong while sending your message. Please try again.");
    }
  }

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
    setConfirmClear(false);
    void requestAssistantResponse(userMessage);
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

  function onRetry() {
    if (!pendingMessage || isSubmitting) return;
    void requestAssistantResponse(pendingMessage);
  }

  function onClearConversation() {
    if (isSubmitting) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    setMessages([]);
    setInput("");
    setError(null);
    setPendingMessage(null);
    setConfirmClear(false);
    setUiState("empty");
    composerRef.current?.focus();
  }

  return (
    <section className="flex w-full max-w-3xl flex-col rounded-3xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-5 dark:border-zinc-800">
        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Air India Assistant (Demo)</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            How can I help you today?
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="inline-flex h-9 items-center justify-center rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 reduce-motion:hover:bg-transparent dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
            >
              Cancel
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClearConversation}
            disabled={isSubmitting || (!hasConversation && !confirmClear)}
            className="inline-flex h-9 items-center justify-center rounded-full border border-zinc-300 bg-white px-3 text-xs font-medium text-zinc-700 reduce-motion:hover:bg-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
            aria-label={confirmClear ? "Confirm clear conversation" : "Start new conversation"}
          >
            {confirmClear ? "Confirm clear" : "New chat"}
          </button>
        </div>
      </div>
      {confirmClear ? (
        <p className="border-b border-zinc-200 bg-zinc-100/80 px-6 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400" role="status">
          Clear this conversation? This removes the current transcript from this screen.
        </p>
      ) : null}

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
                  className="rounded-full border border-zinc-300 bg-white px-3 py-2 text-left text-sm text-zinc-700 reduce-motion:hover:bg-transparent dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100"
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
            {uiState === "streaming" ? "Assistant is responding..." : "Assistant is preparing a response..."}
          </p>
        ) : null}

        {(uiState === "error" || uiState === "provider_unavailable") && error ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100" role="alert">
            <p>{error}</p>
            {canRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex items-center rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 reduce-motion:hover:bg-transparent dark:border-amber-800 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-900/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900 dark:focus-visible:outline-amber-100"
              >
                Retry
              </button>
            ) : null}
          </div>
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
