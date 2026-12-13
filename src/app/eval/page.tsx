"use client";

import Link from "next/link";

import { useState } from "react";

type Case = { id: string; category: string; expectedIntent: string; query: string };

type RawCase = { id: string; category: string; expectedIntent: string; turns: Array<{ content: string }> };

type Dataset = { version: string; cases: Case[] };

type Result = { id: string; status: number | string; ok: boolean; latency: number; response: string };

export default function EvalPage() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [version, setVersion] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setResults([]);
    try {
      await runSuite();
    } catch (e) {
      // Safety net: a run failure must never leave the button stuck on "Running...".
      setResults((prev) => [
        ...prev,
        { id: "runner", status: "error", ok: false, latency: 0, response: String(e) },
      ]);
    } finally {
      setRunning(false);
    }
  }

  async function runSuite() {
    let res: Response;
    try {
      res = await fetch("/eval-dataset.json", { cache: "no-store" });
    } catch (e) {
      setResults([{ id: "loader", status: "error", ok: false, latency: 0, response: String(e) }]);
      return;
    }
    if (!res.ok) {
      setResults([{ id: "loader", status: res.status, ok: false, latency: 0, response: `Dataset request failed with HTTP ${res.status}` }]);
      return;
    }
    let raw: unknown;
    try {
      raw = await res.json();
    } catch (e) {
      setResults([{ id: "loader", status: "error", ok: false, latency: 0, response: `Failed to parse dataset: ${String(e)}` }]);
      return;
    }
    if (
      !raw ||
      typeof raw !== "object" ||
      !Array.isArray((raw as { cases?: unknown }).cases)
    ) {
      setResults([{ id: "loader", status: "error", ok: false, latency: 0, response: "Dataset has an unexpected shape." }]);
      return;
    }
    const dataset = raw as { version?: string; cases: RawCase[] };
    const data: Dataset = {
      version: dataset.version ?? "",
      cases: dataset.cases.map((c) => ({
        id: c.id,
        category: c.category,
        expectedIntent: c.expectedIntent,
        query: c.turns[c.turns.length - 1].content,
      })),
    };
    setVersion(data.version);
    setCases(data.cases);
    const out: Result[] = [];
    for (const c of data.cases) {
      const start = performance.now();
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: [], currentMessage: { role: "user", content: c.query, id: c.id, createdAt: new Date().toISOString() } }),
        });
        const json = (await r.json()) as { ok: boolean; content?: string; error?: string };
        out.push({ id: c.id, status: r.status, ok: json.ok, latency: Math.round(performance.now() - start), response: json.content ?? json.error ?? "" });
      } catch (e) {
        out.push({ id: c.id, status: "error", ok: false, latency: Math.round(performance.now() - start), response: String(e) });
      }
      setResults([...out]);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Evaluation runner</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Run the curated dataset against the chat API.
          {version ? ` · Dataset version ${version}` : null}
        </p>
      </header>
      <div className="flex items-center gap-3">
        <Link href="/" className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised">Back</Link>
        <button onClick={run} disabled={running} className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised disabled:cursor-not-allowed disabled:opacity-40">
        {running ? "Running..." : "Run evaluation"}
      </button>
      </div>
      <section className="mt-8 grid gap-4">
        {results.map((r, i) => (
          <article key={r.id} className="rounded-2xl border border-line bg-paper-raised p-4 shadow-sm transition-all duration-300 ease-out">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-ink">{r.id}</span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.ok ? "bg-emerald-200 text-emerald-900" : "bg-rose-200 text-rose-900"}`}>
                {r.ok ? "PASS" : "FAIL"} · HTTP {r.status} · {r.latency}ms
              </span>
            </div>
            <p className="mt-3 text-sm font-medium text-ink">{cases[i]?.query || "(empty query)"}</p>
            <div className="mt-2 max-h-40 overflow-y-auto rounded-lg bg-paper px-3 py-2 text-xs text-ink-soft break-words">
              {r.response}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
