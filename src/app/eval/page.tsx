"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";

import { DEFAULT_GROQ_MODEL } from "@/lib/ai/model-config";
import { scoreCase } from "@/features/evaluation/score-case";
import { CATEGORY_LABELS } from "@/features/evaluation/category-labels";
import { buildRunSummary } from "@/features/evaluation/run-summary";
import {
  evalDatasetSchema,
  type EvalCase,
  type EvalCategory,
} from "@/features/evaluation/dataset.schema";
import {
  chatSourceReferenceSchema,
  flightResultSchema,
  type ChatSourceReference,
  type FlightResult,
} from "@/features/chat/types";

import { EvalRunSummary } from "./run-summary";

type RawCase = {
  id: string;
  category: string;
  expectedIntent: string;
  turns: Array<{ content: string }>;
};

type Dataset = { version: string; cases: RawCase[] };

type Outcome = "pass" | "fail" | "infrastructure" | "cancelled";

type CaseResult = {
  id: string;
  category: EvalCategory | "";
  query: string;
  expectedOutcome: string;
  status: number | string;
  outcome: Outcome;
  reason: string;
  latency: number;
  correlationId?: string;
};

/** The case currently waiting on the chat API, rendered one at a time. */
type CurrentTest = {
  index: number;
  total: number;
  id: string;
  category: EvalCategory;
  query: string;
  expectedOutcome: string;
};

type RunState = "idle" | "running" | "cancelled" | "dataset_error";

function categoryColor(category: EvalCategory): string {
  switch (category) {
    case "policy":
      return "bg-brass-soft/25 text-brass-strong";
    case "flight_search":
      return "bg-vermillion/10 text-vermillion";
    case "conversation":
      return "bg-success/10 text-success";
    case "abstention":
      return "bg-warn/10 text-warn";
    case "malformed":
      return "bg-danger/10 text-danger";
  }
}

function parseSources(value: unknown): ChatSourceReference[] | undefined {
  const parsed = chatSourceReferenceSchema.array().safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function parseFlightResults(value: unknown): FlightResult[] | undefined {
  const parsed = flightResultSchema.array().safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Maps a dataset turn to the wire shape accepted by the chat API, preserving
 * assistant metadata so follow-ups can resolve prior structured results.
 */
function toRequestMessage(turn: EvalCase["turns"][number]) {
  return {
    id: turn.id,
    role: turn.role,
    content: turn.content,
    createdAt: turn.createdAt,
    ...(turn.metadata ? { metadata: turn.metadata } : {}),
  };
}

function buildExpectedOutcome(caze: EvalCase): string {
  const parts: string[] = [];
  parts.push(`intent: ${caze.expectedIntent}`);

  if (caze.expectHttpStatus != null) {
    parts.push(`expect HTTP ${caze.expectHttpStatus}`);
  }
  if (caze.expectAbstention === true) {
    parts.push(`abstain: ${caze.abstentionBehavior ?? "no answer"}`);
  }
  const expectedFlightNumbers = caze.expectedFlightNumbers;
  if (expectedFlightNumbers != null && expectedFlightNumbers.length > 0) {
    parts.push(`flights: ${expectedFlightNumbers.join(", ")}`);
  }
  if (caze.expectNoFlights === true) {
    parts.push("no flights");
  }
  const requiredFacts = caze.requiredFacts;
  if (requiredFacts != null && requiredFacts.length > 0) {
    parts.push(`facts: ${requiredFacts.join(", ")}`);
  }
  const expectedSourceIds = caze.expectedSourceIds;
  if (expectedSourceIds != null && expectedSourceIds.length > 0) {
    parts.push(`sources: ${expectedSourceIds.join(", ")}`);
  }
  const forbiddenClaims = caze.forbiddenClaims;
  if (forbiddenClaims != null && forbiddenClaims.length > 0) {
    parts.push(`no: ${forbiddenClaims.join(", ")}`);
  }

  return parts.join("; ");
}

function outcomeLabel(outcome: Outcome): string {
  switch (outcome) {
    case "pass":
      return "PASS";
    case "fail":
      return "FAIL";
    case "infrastructure":
      return "INFRASTRUCTURE";
    case "cancelled":
      return "CANCELLED";
  }
}

function outcomeColor(outcome: Outcome): string {
  switch (outcome) {
    case "pass":
      return "bg-emerald-200 text-emerald-900";
    case "fail":
      return "bg-rose-200 text-rose-900";
    case "infrastructure":
      return "bg-amber-200 text-amber-900";
    case "cancelled":
      return "bg-slate-200 text-slate-900";
  }
}

export default function EvalPage() {
  const [runState, setRunState] = useState<RunState>("idle");
  const [results, setResults] = useState<CaseResult[]>([]);
  const [version, setVersion] = useState<string | null>(null);
  const [runStartedAt, setRunStartedAt] = useState<string | null>(null);
  const [currentTest, setCurrentTest] = useState<CurrentTest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);

  const isRunning = runState === "running";
  const summary = useMemo(() => buildRunSummary(results), [results]);
  const hasRun = runStartedAt != null;
  const showSummary = hasRun && runState !== "dataset_error";
  const showEmptyState =
    !hasRun && runState === "idle" && results.length === 0;

  const runSuite = useCallback(
    async (signal: AbortSignal): Promise<void> => {
      // Load the canonical dataset through the versioned file.
      let res: Response;
      try {
        res = await fetch("/eval-dataset.json", { cache: "no-store", signal });
      } catch (e) {
        if (signal.aborted) {
          return;
        }
        throw e;
      }
      if (!res.ok) {
        throw new Error(`Dataset request failed with HTTP ${res.status}`);
      }
      let raw: unknown;
      try {
        raw = await res.json();
      } catch (e) {
        if (signal.aborted) {
          return;
        }
        throw new Error(`Failed to parse dataset: ${String(e)}`);
      }
      if (
        !raw ||
        typeof raw !== "object" ||
        !Array.isArray((raw as { cases?: unknown }).cases)
      ) {
        throw new Error("Dataset has an unexpected shape.");
      }

      const parsedDataset = raw as { version?: string; cases: RawCase[] };
      const data: Dataset = {
        version: parsedDataset.version ?? "",
        // Preserve all fields from each raw case so the dataset schema
        // validation sees requiredFacts, expectedSourceIds, etc.
        cases: parsedDataset.cases.map((c) => ({ ...c })),
      };

      // Validate against the versioned dataset schema.
      const parsed = evalDatasetSchema.safeParse(data);
      if (!parsed.success) {
        throw new Error(
          `Dataset schema validation failed: ${parsed.error
            .issues.map((i) => i.message)
            .join(", ")}`,
        );
      }

      const evalCases = parsed.data.cases;
      setVersion(parsed.data.version);
      setRunStartedAt(new Date().toISOString());

      const out: CaseResult[] = [];
      for (const [index, caze] of evalCases.entries()) {
        if (signal.aborted) {
          break;
        }

        const currentTurn = caze.turns[caze.turns.length - 1];
        const history = caze.turns.slice(0, -1).map(toRequestMessage);
        const query = currentTurn.content;
        const expectedOutcome = buildExpectedOutcome(caze);
        const start = performance.now();

        setCurrentTest({
          index: index + 1,
          total: evalCases.length,
          id: caze.id,
          category: caze.category,
          query,
          expectedOutcome,
        });

        try {
          const r = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify({
              messages: history,
              currentMessage: toRequestMessage(currentTurn),
            }),
          });

          const latency = Math.round(performance.now() - start);
          const json = (await r.json()) as {
            ok: boolean;
            content?: string;
            error?: string;
            sources?: unknown;
            flightResults?: unknown;
            correlationId?: string;
          };

          // Infrastructure failures (5xx provider/retrieval) are not quality
          // fails — a 503 is infrastructure, not a wrong policy answer.
          if (r.status >= 500) {
            out.push({
              id: caze.id,
              category: caze.category,
              query,
              expectedOutcome,
              status: r.status,
              outcome: "infrastructure",
              reason: json.error ?? `HTTP ${r.status}`,
              latency,
              correlationId: json.correlationId,
            });
            setResults([...out]);
            continue;
          }

          const observed = {
            status: r.status,
            content: json.content,
            sources: parseSources(json.sources),
            flightResults: parseFlightResults(json.flightResults),
            correlationId: json.correlationId,
          };

          // Drive PASS/FAIL from the deterministic scorer, not from json.ok.
          const score = scoreCase(caze, observed);

          const outcome: Outcome = score.pass ? "pass" : "fail";
          const reason = score.pass
            ? "All checks passed"
            : score.checks
                .filter((c) => !c.pass)
                .map((c) => `${c.name}: ${c.reason ?? "failed"}`)
                .join("; ");

          out.push({
            id: caze.id,
            category: caze.category,
            query,
            expectedOutcome,
            status: r.status,
            outcome,
            reason,
            latency,
            correlationId: json.correlationId,
          });
        } catch (e) {
          if (signal.aborted) {
            break;
          }

          const latency = Math.round(performance.now() - start);
          out.push({
            id: caze.id,
            category: caze.category,
            query,
            expectedOutcome,
            status: "error",
            outcome: "infrastructure",
            reason: String(e),
            latency,
          });
        }

        setResults([...out]);
      }
    },
    [setVersion],
  );

  const cancel = useCallback(() => {
    if (!isRunning) {
      return;
    }
    cancelledRef.current = true;
    abortRef.current?.abort();
  }, [isRunning]);

  const run = useCallback(async () => {
    if (isRunning) {
      return; // ignore second click while a run is active
    }

    cancelledRef.current = false;
    abortRef.current = new AbortController();
    setRunState("running");
    setResults([]);
    setCurrentTest(null);
    setRunStartedAt(null);

    let datasetError: unknown = null;

    try {
      await runSuite(abortRef.current.signal);
    } catch (e) {
      datasetError = e;
    } finally {
      abortRef.current = null;
      setCurrentTest(null);
      const wasCancelled = cancelledRef.current;
      cancelledRef.current = false;
      if (datasetError) {
        // Dataset load failure: show a visible error and return the button
        // to "Run evaluation".
        setRunState("dataset_error");
        setResults([
          {
            id: "loader",
            category: "",
            query: "",
            expectedOutcome: "",
            status: "error",
            outcome: "infrastructure",
            reason: String(datasetError),
            latency: 0,
          },
        ]);
      } else if (wasCancelled) {
        setRunState("cancelled");
      } else {
        setRunState("idle");
      }
    }
  }, [isRunning, runSuite]);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Evaluation runner
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Run the curated dataset against the chat API. Summary figures come
          from the current run only.
          {version ? ` · Dataset version ${version}` : null}
        </p>
      </header>
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
        >
          Back
        </Link>
        {isRunning ? (
          <button
            onClick={cancel}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised"
          >
            Cancel
          </button>
        ) : (
          <button
            onClick={run}
            disabled={isRunning}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised disabled:cursor-not-allowed disabled:opacity-40"
          >
            Run evaluation
          </button>
        )}
        {runState === "cancelled" && (
          <span className="text-xs text-ink-soft">
            Run cancelled — completed results are shown above.
          </span>
        )}
      </div>

      {currentTest ? (
        <section
          aria-live="polite"
          aria-atomic="true"
          className="mt-6 rounded-2xl border border-line-strong bg-paper-raised p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full bg-vermillion motion-safe:animate-pulse"
              />
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                Running
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${categoryColor(currentTest.category)}`}
              >
                {CATEGORY_LABELS[currentTest.category]}
              </span>
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-ink">
                {currentTest.id}
              </span>
            </div>
            <span className="font-mono text-xs text-ink-muted">
              Case {currentTest.index} of {currentTest.total}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="mt-3 h-1 overflow-hidden rounded-full bg-paper-sunken"
          >
            <div
              className="h-full rounded-full bg-vermillion transition-[width] duration-300 ease-out"
              style={{
                width: `${Math.round(
                  ((currentTest.index - 1) / currentTest.total) * 100,
                )}%`,
              }}
            />
          </div>
          <p className="mt-3 text-sm text-ink">
            Query: {currentTest.query.trim().length > 0 ? currentTest.query : "(empty message)"}
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Expected: {currentTest.expectedOutcome}
          </p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
            Waiting for response…
          </p>
        </section>
      ) : null}

      {isRunning && !currentTest && !hasRun ? (
        <p role="status" className="mt-6 text-sm text-ink-muted">
          Loading dataset…
        </p>
      ) : null}

      {showSummary ? (
        <EvalRunSummary
          report={summary}
          datasetVersion={version}
          modelId={DEFAULT_GROQ_MODEL}
          startedAt={runStartedAt}
          partial={runState === "running" || runState === "cancelled"}
        />
      ) : null}

      {showEmptyState ? (
        <section className="mt-6 rounded-2xl border border-dashed border-line bg-paper-raised p-6">
          <p className="text-sm font-medium text-ink">
            No evaluation run yet.
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Run the dataset to compute totals, category breakdowns, and
            end-to-end latency.
          </p>
        </section>
      ) : null}

      <section className="mt-8 grid gap-4">
        {results.map((r) => (
          <article
            key={r.id}
            className="rounded-2xl border border-line bg-paper-raised p-4 shadow-sm transition-all duration-300 ease-out"
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className="font-mono text-xs font-bold uppercase tracking-wider text-ink"
              >
                {r.id}
              </span>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${outcomeColor(r.outcome)}`}
              >
                {outcomeLabel(r.outcome)} · HTTP {r.status} · {r.latency}ms
                {r.correlationId ? ` · corr: ${r.correlationId}` : null}
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-soft">
              Query: {r.query}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Expected: {r.expectedOutcome}
            </p>
            <p className="mt-1 text-sm text-ink-soft">Reason: {r.reason}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
