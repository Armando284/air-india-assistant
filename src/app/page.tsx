import { DemoDisclosure } from "@/components/demo-disclosure";
import { ChatConnector } from "@/components/chat/chat-connector";

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-10 shrink-0 place-items-center rounded-full border border-line-strong bg-paper-raised"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-6 text-vermillion"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.5"
      >
        <circle cx="12" cy="12" r="8.25" className="opacity-25" />
        <path d="M6.5 14.5 17 8" />
        <circle cx="17" cy="8" r="1.6" className="fill-current" stroke="none" />
        <circle cx="6.5" cy="14.5" r="1.6" className="fill-current" stroke="none" />
      </svg>
    </span>
  );
}

export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-paper text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_15%_-10%,color-mix(in_srgb,var(--brass)_16%,transparent),transparent_60%),radial-gradient(90%_70%_at_100%_0%,color-mix(in_srgb,var(--vermillion)_9%,transparent),transparent_55%)]"
      />
      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-ink-muted">
                Air India
              </p>
              <p className="font-display text-lg leading-none text-ink">Concierge</p>
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
            <span className="hidden sm:inline">DEL · BOM · BLR</span>
            <span aria-hidden="true" className="h-3 w-px bg-line" />
            <span className="text-brass-strong">Unofficial demo</span>
          </div>
        </header>

        <DemoDisclosure />

        <main className="flex flex-1 items-stretch">
          <ChatConnector />
        <a href="/eval" className="inline-flex items-center rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:text-ink">Run evaluation</a>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
          <span>Sample flight data · Not a booking service</span>
          <span>Built for a technical exercise</span>
        </footer>
      </div>
    </div>
  );
}
