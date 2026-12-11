import { NextResponse } from "next/server";

import { getHealthSnapshot } from "@/lib/health";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode"); // all|groq|weaviate

  const includeGroq = mode !== "weaviate";
  const includeWeaviate = mode !== "groq";

  const snapshot = await getHealthSnapshot({ includeGroq, includeWeaviate });
  return NextResponse.json(snapshot, {
    status: snapshot.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
