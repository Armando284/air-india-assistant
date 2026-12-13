"use client";

import { useState } from "react";

type Case = { id: string; category: string; query: string; expectedIntent: string; expectAnswer: boolean };

type Result = { id: string; status: number | string; ok: boolean; latency: number; response: string };

export default function EvalPage() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);

  async function run() {
    setRunning(true);
    setResults([]);
    const res = await fetch("/eval-dataset.json");
    const cases: Case[] = await res.json();
    const out: Result[] = [];
    for (const c of cases) {
      const start = performance.now();
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: [], currentMessage: { role: "user", content: c.query, id: c.id, createdAt: new Date().toISOString() } }),
        });
        const data = (await r.json()) as { ok: boolean; content?: string; error?: string };
        out.push({ id: c.id, status: r.status, ok: data.ok, latency: Math.round(performance.now() - start), response: data.content ?? data.error ?? "" });
      } catch (e) {
        out.push({ id: c.id, status: "error", ok: false, latency: Math.round(performance.now() - start), response: String(e) });
      }
      setResults([...out]);
    }
    setRunning(false);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Evaluation runner</h1>
      <button onClick={run} disabled={running} className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-raised disabled:cursor-not-allowed disabled:opacity-40">
        {running ? "Running..." : "Run evaluation"}
      </button>
      <pre className="mt-6 whitespace-pre-wrap text-xs">{JSON.stringify(results, null, 2)}</pre>
    </main>
  );
}
