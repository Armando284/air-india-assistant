const DISCLOSURE_TITLE = "Demo notice";
const DISCLOSURE_TEXT =
  "This is an unofficial Air India-inspired demo assistant for a technical exercise. It is not affiliated with or endorsed by Air India. Flight information shown here is sample/mock data only and is not real-time availability, pricing, or a booking offer.";

export function DemoDisclosure() {
  return (
    <section
      aria-label="Demo disclosure"
      className="flex w-full items-start gap-3 rounded-xl border border-line bg-paper-raised/70 px-4 py-3"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-brass-soft font-mono text-[10px] font-semibold text-brass-strong"
      >
        i
      </span>
      <div className="min-w-0">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-strong">
          {DISCLOSURE_TITLE}
        </p>
        <p className="mt-1 text-[13px] leading-6 text-ink-soft">{DISCLOSURE_TEXT}</p>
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
