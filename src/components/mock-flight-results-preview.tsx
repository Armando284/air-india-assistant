import { MockFlightDataLabel } from "@/components/demo-disclosure";

const SAMPLE_FLIGHTS = [
  {
    id: "demo-ai-101",
    flightNumber: "AI 101",
    route: "DEL -> BOM",
    departure: "2026-12-12 09:30",
    arrival: "2026-12-12 11:45",
    duration: "2h 15m",
    fare: "INR 6,500",
  },
  {
    id: "demo-ai-203",
    flightNumber: "AI 203",
    route: "DEL -> BOM",
    departure: "2026-12-12 14:15",
    arrival: "2026-12-12 16:35",
    duration: "2h 20m",
    fare: "INR 7,200",
  },
];

export function MockFlightResultsPreview() {
  return (
    <section className="w-full max-w-3xl rounded-3xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Temporary UI preview</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Sample flight results
          </h2>
        </div>
        <MockFlightDataLabel />
      </div>

      <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        These example results are static demo data for UI verification only. No real-time availability, pricing, or booking actions are provided.
      </p>

      <ul className="mt-5 space-y-3">
        {SAMPLE_FLIGHTS.map((flight) => (
          <li
            key={flight.id}
            className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {flight.flightNumber} <span className="font-normal text-zinc-500">({flight.route})</span>
              </p>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{flight.fare}</p>
            </div>
            <dl className="mt-3 grid gap-2 text-sm text-zinc-600 dark:text-zinc-400 sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Departure</dt>
                <dd>{flight.departure}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Arrival</dt>
                <dd>{flight.arrival}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-zinc-500">Duration</dt>
                <dd>{flight.duration}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
