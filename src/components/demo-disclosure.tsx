const DISCLOSURE_TITLE = "Demo notice";
const DISCLOSURE_TEXT =
  "This is an unofficial Air India-inspired demo assistant for a technical exercise. It is not affiliated with or endorsed by Air India. Flight information shown here is sample/mock data only and is not real-time availability, pricing, or a booking offer.";

export function DemoDisclosure() {
  return (
    <section
      aria-label="Demo disclosure"
      className="flex w-full items-start gap-3 rounded-xl border border-amber-400/60 bg-amber-50 px-4 py-3 dark:border-amber-500/40 dark:bg-amber-950/40"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-amber-500 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300"
      >
        i
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-700 dark:text-amber-300">
            {DISCLOSURE_TITLE}
          </p>
          <a href="/eval" className="inline-flex shrink-0 items-center rounded-lg border border-amber-500/60 bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-200 dark:border-amber-400/40 dark:bg-amber-900/40 dark:text-amber-200 dark:hover:bg-amber-900/60">
            Run evaluation
          </a>
        </div>
        <p className="mt-1 text-[13px] leading-6 text-amber-900 dark:text-amber-100">{DISCLOSURE_TEXT}</p>
      </div>
    </section>
  );
}

export function MockFlightDataLabel() {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-md border border-brass-soft/70 bg-paper-sunken px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-brass-strong">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-brass" />
      Sample data only — not live availability or pricing
    </p>
  );
}
