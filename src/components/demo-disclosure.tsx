const DISCLOSURE_TITLE = "Demo notice";
const DISCLOSURE_TEXT =
  "This is an unofficial Air India-inspired demo assistant for a technical exercise. It is not affiliated with or endorsed by Air India. Flight information shown here is sample/mock data only and is not real-time availability, pricing, or a booking offer.";

export function DemoDisclosure() {
  return (
    <section
      aria-label="Demo disclosure"
      className="w-full max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="text-sm font-semibold">{DISCLOSURE_TITLE}</p>
      <p className="mt-1 text-sm leading-6">{DISCLOSURE_TEXT}</p>
    </section>
  );
}

export function MockFlightDataLabel() {
  return (
    <p className="inline-flex rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      Sample data only — not live availability or pricing
    </p>
  );
}
