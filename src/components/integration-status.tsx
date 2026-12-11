import { getHealthSnapshot, type IntegrationStatus } from "@/lib/health";
import { DemoDisclosure } from "@/components/demo-disclosure";

function Badge({ ok }: { ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
        ok
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
      }`}
    >
      {ok ? "Connected" : "Error"}
    </span>
  );
}

function Card({
  name,
  status,
}: {
  name: string;
  status: IntegrationStatus;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">{name}</h2>
        <Badge ok={status.ok} />
      </div>
      <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{status.message}</p>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-500">Latency: {status.latencyMs}ms</p>
    </div>
  );
}

export async function IntegrationStatusPanel() {
  const snapshot = await getHealthSnapshot();

  return (
    <section className="w-full max-w-3xl rounded-3xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Development integration check</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Groq + Weaviate status
          </h1>
        </div>
        <div className="text-right">
          <Badge ok={snapshot.ok} />
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-500">
            Checked: {new Date(snapshot.timestamp).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <DemoDisclosure />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card name="Groq (LLM)" status={snapshot.checks.groq} />
        <Card name="Weaviate (Vector DB)" status={snapshot.checks.weaviate} />
      </div>

      <p className="mt-5 text-xs leading-5 text-zinc-500 dark:text-zinc-500">
        Server-side checks only. Refresh the page to re-run. Configure <code>GROQ_HEALTHCHECK_MODEL</code> to override the Groq test model.
      </p>
    </section>
  );
}
