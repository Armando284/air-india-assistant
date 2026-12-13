"use client";

import { useRef, useState } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { MockFlightDataLabel } from "@/components/demo-disclosure";
import type {
  ChatMessage,
  ChatSourceReference,
  FlightResult,
  FlightResultStatus,
} from "@/features/chat/types";

const SUGGESTED_PROMPTS = [
  "What is the cabin baggage allowance?",
  "Find flights from Delhi to Mumbai tomorrow.",
  "What documents do I need for international travel?",
] as const;

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 font-medium transition-colors duration-200 ease-out-soft reduce-motion:hover:bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const FLIGHT_STATUS_LABEL: Record<FlightResultStatus, string> = {
  scheduled: "Scheduled",
  delayed: "Delayed",
  cancelled: "Cancelled",
  boarding: "Boarding",
  departed: "Departed",
  arrived: "Arrived",
  unknown: "Status unknown",
};

const FLIGHT_STATUS_DOT: Record<FlightResultStatus, string> = {
  scheduled: "bg-brass",
  delayed: "bg-warn",
  cancelled: "bg-danger",
  boarding: "bg-success",
  departed: "bg-ink-muted",
  arrived: "bg-success",
  unknown: "bg-line-strong",
};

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
      <div className="my-3 w-full overflow-x-auto rounded-lg border border-line [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-xs [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border-b [&_th]:border-line [&_th]:bg-paper-sunken [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-top [&_th]:font-mono [&_th]:text-[10px] [&_th]:uppercase [&_th]:tracking-[0.12em] [&_th]:text-ink-muted">
        <table>{children}</table>
      </div>
    );
  },
};

function SourceList({ sources }: { sources: readonly ChatSourceReference[] }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
        Sources
      </p>
      <ul className="mt-2 space-y-1.5">
        {sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-baseline gap-1.5 text-sm text-vermillion underline decoration-vermillion/40 underline-offset-2 transition-colors duration-200 ease-out-soft hover:text-vermillion-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {source.title}
              <span
                aria-hidden="true"
                className="text-[0.7em] transition-transform duration-200 ease-out-soft group-hover:-translate-y-0.5"
              >
                ↗
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FlightDepartures({ flights }: { flights: readonly FlightResult[] }) {
  return (
    <div className="mt-4 rounded-xl border border-line bg-paper px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-strong">
          Departures
        </p>
        <MockFlightDataLabel />
      </div>
      <ul className="mt-2 divide-y divide-line">
        {flights.map((flight) => (
          <li
            key={flight.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span className="min-w-0 break-words font-mono text-[11px] tracking-tight text-ink-soft">
              {flight.flightNumber} · {flight.origin} → {flight.destination} ·{" "}
              {flight.departureTime.slice(11, 16)}
              {flight.priceLabel ? ` · ${flight.priceLabel}` : ""}
            </span>
            <span
              aria-hidden="true"
              title={FLIGHT_STATUS_LABEL[flight.status]}
              className={`size-2 shrink-0 rounded-full ${FLIGHT_STATUS_DOT[flight.status]}`}
            />
          </li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
        {flights.length} sample {flights.length === 1 ? "flight" : "flights"}
      </p>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const flightResults = message.metadata?.flightResults;
  const sources = message.metadata?.sources;

  if (isUser) {
    return (
      <li className="flex justify-end motion-safe:animate-[reveal-up_.45s_ease-out_both]">
        <div className="max-w-[85%] rounded-xl border border-line bg-paper-raised px-4 py-3 text-ink shadow-[0_1px_0_rgba(0,0,0,0.04)]">
          <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-ink-soft">
            You
          </p>
          <p className="whitespace-pre-wrap break-words text-sm leading-6">
            {message.content}
          </p>
        </div>
      </li>
    );
  }

  return (
    <li className="motion-safe:animate-[reveal-up_.45s_ease-out_both]">
      <article className="rounded-xl border border-line bg-paper-raised px-4 py-4">
        <header className="mb-3 flex items-center gap-3">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-vermillion" />
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-muted">
            Assistant
          </p>
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </header>
        <div className="space-y-3 break-words text-[15px] leading-7 text-ink-soft [&_a]:font-medium [&_a]:text-vermillion [&_a]:underline [&_a]:decoration-vermillion/40 [&_a]:underline-offset-2 [&_a:hover]:text-vermillion-strong [&_blockquote]:border-l-2 [&_blockquote]:border-brass-soft [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-ink-muted [&_code]:rounded [&_code]:bg-paper-sunken [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-ink [&_em]:italic [&_h1]:mt-4 [&_h1]:font-display [&_h1]:text-lg [&_h1]:text-ink [&_h2]:mt-4 [&_h2]:font-display [&_h2]:text-base [&_h2]:text-ink [&_h3]:mt-3 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-ink [&_h4]:mt-3 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:text-ink [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-paper-sunken [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
          <Markdown
            remarkPlugins={remarkPlugins}
            allowedElements={allowedMarkdownElements}
            urlTransform={safeMarkdownUrl}
            components={markdownComponents}
          >
            {message.content}
          </Markdown>
        </div>
        {flightResults?.length ? (
          <FlightDepartures flights={flightResults} />
        ) : null}
        {sources?.length ? <SourceList sources={sources} /> : null}
        {message.truncated ? (
          <p className="mt-3 border-l-2 border-brass pl-3 font-mono text-[10px] uppercase leading-5 tracking-[0.12em] text-ink-muted">
            The assistant response was shortened due to length limits. Ask a
            follow-up for more details.
          </p>
        ) : null}
      </article>
    </li>
  );
}

function EmptyConsole() {
  return (
    <div className="hidden h-full min-h-[260px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-line bg-paper/50 px-6 py-10 text-center lg:flex">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.24em] text-brass-strong">
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-vermillion motion-safe:animate-[soft-pulse_2.4s_ease-in-out_infinite]"
        />
        Desk ready
      </div>
      <p className="max-w-xs text-sm leading-6 text-ink-muted">
        Your conversation appears here. Ask about baggage, flights, or travel
        documents to begin.
      </p>
      <div aria-hidden="true" className="mt-1 flex w-full max-w-[220px] items-center gap-2">
        <span className="size-1.5 rounded-full border border-line-strong" />
        <span className="h-px flex-1 origin-left bg-line-strong motion-safe:animate-[route-draw_1.2s_ease-out_both]" />
        <span className="size-1.5 rounded-full border border-vermillion" />
      </div>
    </div>
  );
}

function TypingStatus({ streaming }: { streaming: boolean }) {
  return (
    <p
      className="mt-4 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted"
      role="status"
      aria-live="polite"
    >
      <span aria-hidden="true" className="flex items-center gap-1">
        <span className="size-1.5 rounded-full bg-vermillion motion-safe:animate-[soft-pulse_1.2s_ease-in-out_infinite]" />
        <span className="size-1.5 rounded-full bg-vermillion [animation-delay:150ms] motion-safe:animate-[soft-pulse_1.2s_ease-in-out_infinite]" />
        <span className="size-1.5 rounded-full bg-vermillion [animation-delay:300ms] motion-safe:animate-[soft-pulse_1.2s_ease-in-out_infinite]" />
      </span>
      <span>
        {streaming
          ? "Assistant is responding..."
          : "Assistant is preparing a response..."}
      </span>
    </p>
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
  const canRetry =
    (uiState === "error" || uiState === "provider_unavailable") &&
    pendingMessage !== null;
  const hasConversation =
    messages.length > 0 || input.trim().length > 0 || pendingMessage !== null;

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
      const priorMessages = messages.filter(
        (message) => message.id !== userMessage.id,
      );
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
        setError(
          "The assistant is temporarily unavailable right now. Please try again in a moment.",
        );
        return;
      }

      setUiState("error");
      setError(
        "Something went wrong while sending your message. Please try again.",
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setUiState("error");
      setError(
        "Something went wrong while sending your message. Please try again.",
      );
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
    <section className="relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-paper-raised shadow-[0_1px_0_rgba(0,0,0,0.03),0_24px_60px_-44px_rgba(27,25,22,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-vermillion" />
          <div className="min-w-0">
            <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
              Air India Assistant (Demo)
            </p>
            <p className="font-display text-base leading-tight text-ink">
              The concierge desk
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className={`${BUTTON_BASE} h-9 rounded-lg border border-line bg-paper px-3 text-xs text-ink-soft hover:border-line-strong hover:text-ink`}
            >
              Cancel
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClearConversation}
            disabled={isSubmitting || (!hasConversation && !confirmClear)}
            aria-label={
              confirmClear ? "Confirm clear conversation" : "Start new conversation"
            }
            className={`${BUTTON_BASE} h-9 rounded-lg border border-line bg-paper px-3 text-xs text-ink-soft hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {confirmClear ? "Confirm clear" : "New chat"}
          </button>
        </div>
      </div>
      {confirmClear ? (
        <p
          className="border-b border-line bg-paper-sunken px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted sm:px-6"
          role="status"
        >
          Clear this conversation? This removes the current transcript from this
          screen.
        </p>
      ) : null}

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <aside className="relative border-b border-line px-4 py-6 sm:px-6 lg:border-b-0 lg:border-r">
          <svg
            aria-hidden="true"
            viewBox="0 0 160 80"
            className="pointer-events-none absolute right-5 top-7 hidden h-16 w-28 text-brass-soft lg:block"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          >
            <path d="M4 64C40 64 44 16 84 16s46 36 72 44" className="opacity-60" />
            <circle cx="84" cy="16" r="2.4" className="fill-current" stroke="none" />
          </svg>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-vermillion">
            Travel concierge
          </p>
          <h1 className="mt-3 max-w-[16ch] font-display text-[clamp(1.9rem,3.6vw,2.6rem)] font-light leading-[1.03] tracking-[-0.015em] text-ink">
            How can I help you today?
          </h1>
          <p
            className={
              messages.length > 0
                ? "mt-4 hidden max-w-md text-sm leading-6 text-ink-soft lg:block"
                : "mt-4 max-w-md text-sm leading-6 text-ink-soft"
            }
          >
            Ask about airline policies, flight information, or travel help. This
            is an unofficial demo and does not provide booking actions.
          </p>
          <div className={messages.length > 0 ? "mt-6 hidden lg:block" : "mt-6"}>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
              Start with
            </p>
            <div className="mt-2.5 flex flex-col gap-2" aria-label="Suggested prompts">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSuggestionSelect(prompt)}
                  className={`${BUTTON_BASE} group w-full justify-between rounded-lg border border-line bg-paper px-3.5 py-2.5 text-left text-[13px] leading-5 text-ink-soft hover:border-line-strong hover:bg-paper-sunken hover:text-ink`}
                >
                  <span className="pr-3">{prompt}</span>
                  <span
                    aria-hidden="true"
                    className="text-brass transition-transform duration-200 ease-out-soft group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p
            className={
              messages.length > 0
                ? "mt-6 hidden font-mono text-[10px] uppercase leading-5 tracking-[0.14em] text-ink-muted lg:block"
                : "mt-6 font-mono text-[10px] uppercase leading-5 tracking-[0.14em] text-ink-muted"
            }
          >
            Policy answers cite their source. Flight results are sample data.
          </p>
        </aside>

        <div className="flex flex-col lg:min-h-[560px]">
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:max-h-[min(58vh,560px)]">
            {messages.length === 0 ? (
              <EmptyConsole />
            ) : (
              <ul className="space-y-4" aria-label="Conversation transcript">
                {messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}
              </ul>
            )}

            {isSubmitting ? <TypingStatus streaming={uiState === "streaming"} /> : null}

            {(uiState === "error" || uiState === "provider_unavailable") && error ? (
              <div
                className="mt-4 flex flex-wrap items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3"
                role="alert"
              >
                <p className="min-w-0 flex-1 text-sm leading-6 text-ink">{error}</p>
                {canRetry ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className={`${BUTTON_BASE} rounded-md bg-vermillion px-3 py-1.5 text-xs text-on-vermillion hover:bg-vermillion-strong`}
                  >
                    Retry
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <form onSubmit={onSubmit} className="border-t border-line px-4 py-4 sm:px-6">
            <label htmlFor="chat-message" className="sr-only">
              Message
            </label>
            <div className="flex items-end gap-2 rounded-xl border border-line bg-paper px-2.5 py-2 transition-colors duration-200 ease-out-soft focus-within:border-line-strong">
              <textarea
                id="chat-message"
                ref={composerRef}
                name="message"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onComposerKeyDown}
                rows={2}
                placeholder="Ask about baggage, flights, or travel documents…"
                className="min-h-[52px] w-full min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-sm leading-6 text-ink placeholder:text-ink-muted focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSubmitting || input.trim().length === 0}
                aria-label="Send message"
                className={`${BUTTON_BASE} size-10 shrink-0 rounded-lg bg-vermillion text-on-vermillion hover:bg-vermillion-strong disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                >
                  <path d="M5 12h13" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
                Enter to send · Shift+Enter for a new line
              </p>
              <p className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-brass-strong sm:block">
                Demo environment
              </p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
