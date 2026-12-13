import { notFound } from "next/navigation";
import { Suspense } from "react";

import { IntegrationStatusPanel } from "@/components/integration-status";

export default function DevIntegrationsPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-16">
      <Suspense fallback={<p>Checking integrations...</p>}>
        <IntegrationStatusPanel />
      </Suspense>
    </main>
  );
}
