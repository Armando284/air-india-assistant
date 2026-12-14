import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
} from "@/features/evaluation/category-labels";
import type {
  LatencyReport,
  LatencyStats,
} from "@/features/evaluation/latency-stats";

export type EvalRunSummaryProps = {
  report: LatencyReport;
  datasetVersion: string | null;
  modelId: string;
  startedAt: string | null;
  partial: boolean;
};

function formatMs(value: number | null): string {
  return value == null ? "—" : `${value} ms`;
}

function formatRate(value: number | null): string {
  return value == null ? "—" : `${Math.round(value * 100)}%`;
}

function formatStartedAt(value: string | null): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-paper p-3">
      <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
        {label}
      </dt>
      <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-ink">
        {value}
      </dd>
    </div>
  );
}

function SummaryRow({
  label,
  stats,
  emphasize = false,
}: {
  label: string;
  stats: LatencyStats;
  emphasize?: boolean;
}) {
  return (
    <tr
      className={
        emphasize
          ? "border-y border-line-strong bg-paper/60"
          : "border-b border-line/70 last:border-0"
      }
    >
      <th
        scope="row"
        className="whitespace-nowrap py-2 pr-4 text-left font-medium text-ink"
      >
        {label}
      </th>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink">
        {stats.count}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink">
        {stats.passCount}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink">
        {stats.failCount}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink">
        {stats.infraErrorCount}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink">
        {formatRate(stats.successRate)}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink-soft">
        {formatMs(stats.latency.min)}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink-soft">
        {formatMs(stats.latency.average)}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink-soft">
        {formatMs(stats.latency.p50)}
      </td>
      <td className="py-2 pr-4 text-right font-mono tabular-nums text-ink-soft">
        {formatMs(stats.latency.p95)}
      </td>
      <td className="py-2 text-right font-mono tabular-nums text-ink-soft">
        {formatMs(stats.latency.max)}
      </td>
    </tr>
  );
}

/**
 * Run summary derived from the current in-memory results. It renders only the
 * values computed by the latency module; it never invents or hardcodes scores.
 */
export function EvalRunSummary({
  report,
  datasetVersion,
  modelId,
  startedAt,
  partial,
}: EvalRunSummaryProps) {
  const categoryRows = CATEGORY_ORDER.filter(
    (category) => report.byCategory[category].count > 0,
  );

  return (
    <section
      aria-labelledby="run-summary-heading"
      className="mt-6 rounded-2xl border border-line bg-paper-raised p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="run-summary-heading"
            className="text-base font-semibold text-ink"
          >
            Run summary
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Figures come from the current in-memory run only.
          </p>
        </div>
        {partial ? (
          <span className="rounded-full bg-warn/10 px-2.5 py-1 text-xs font-semibold text-warn">
            Partial run
          </span>
        ) : null}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Total" value={String(report.overall.count)} />
        <Stat label="Passed" value={String(report.overall.passCount)} />
        <Stat label="Failed" value={String(report.overall.failCount)} />
        <Stat
          label="Infrastructure"
          value={String(report.overall.infraErrorCount)}
        />
        <Stat
          label="Quality success"
          value={formatRate(report.overall.successRate)}
        />
      </dl>

      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Stat label="Dataset version" value={datasetVersion ?? "—"} />
        <Stat label="Run started" value={formatStartedAt(startedAt)} />
        <Stat label="Model" value={modelId} />
      </dl>

      <p className="mt-4 text-xs text-ink-muted">
        Latency series: {report.series}. Timings are sequential single-user
        requests, not a load test.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Counts and latency statistics overall and by category
          </caption>
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">
              <th scope="col" className="py-2 pr-4 font-semibold">
                Category
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Cases
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Pass
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Fail
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Infra
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Success
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Min
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                Avg
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                p50
              </th>
              <th scope="col" className="py-2 pr-4 text-right font-semibold">
                p95
              </th>
              <th scope="col" className="py-2 text-right font-semibold">
                Max
              </th>
            </tr>
          </thead>
          <tbody>
            <SummaryRow label="Overall" stats={report.overall} emphasize />
            {categoryRows.map((category) => (
              <SummaryRow
                key={category}
                label={CATEGORY_LABELS[category]}
                stats={report.byCategory[category]}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
