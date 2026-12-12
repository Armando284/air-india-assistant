import { Suspense } from "react";

import { DemoDisclosure } from "@/components/demo-disclosure";
import { ChatConnector } from "@/components/chat/chat-connector";
import { IntegrationStatusPanel } from "@/components/integration-status";
import { MockFlightResultsPreview } from "@/components/mock-flight-results-preview";

function LoadingPanel() {
  return (
    <section className="w-full max-w-3xl rounded-3xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
      <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Development integration check</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Groq + Weaviate status</h1>
      <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">Checking integrations...</p>
    </section>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-5xl flex-col items-center gap-6">
        <DemoDisclosure />
        <ChatConnector />
        <MockFlightResultsPreview />
        <Suspense fallback={<LoadingPanel />}>
          <IntegrationStatusPanel />
        </Suspense>
      </main>
    </div>
  );
}
