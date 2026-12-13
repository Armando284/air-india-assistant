"use client";

import { useState } from "react";

type Case = { id: string; category: string; query: string; expectedIntent: string; expectAnswer: boolean };

type Result = { id: string; status: number | string; ok: boolean; latency: number; response: string };

export default function EvalPage() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [cases, setCases] = useState<Case[]>([]);

  async function run() {
    setRunning(true);
    setResults([]);
    const res = await fetch("/eval-dataset.json");
    const data: Case[] = await res.json();
    setCases(data);
    const out: Result[] = [];
    for (const c of data) {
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
    setRunning(false);
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Evaluation runner</h1>
        <p className="mt-1 text-sm text-ink-soft">Run the curated dataset against the chat API.</p>
      </header>
      <button onClick={run} disabled={running} className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised disabled:cursor-not-allowed disabled:opacity-40">
        {running ? "Running..." : "Run evaluation"}
      </button>
      <section className="mt-8 grid gap-4">
        {results.map((r, i) => (
          <article key={r.id} className="rounded-2xl border border-line bg-paper-raised p-4 shadow-sm transition-all duration-300 ease-out">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-soft">{r.id}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.ok ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                {r.ok ? "OK" : "FAIL"} · {r.status} · {r.latency}ms
              </span>
            </div>
            <p className="mt-2 text-sm text-ink">{cases[i]?.query}</p>
            <p className="mt-1 line-clamp-3 text-xs text-ink-soft">{r.response}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
EOF
pnpm lint && pnpm build 2>&1 | tail -4