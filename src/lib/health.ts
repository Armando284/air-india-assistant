import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";
import { connection } from "next/server";
import weaviate from "weaviate-client";

import { getServerEnv } from "./env";

export type IntegrationStatus = {
  ok: boolean;
  latencyMs: number;
  message: string;
};

export type HealthSnapshot = {
  ok: boolean;
  timestamp: string;
  checks: {
    groq: IntegrationStatus;
    weaviate: IntegrationStatus;
  };
};

function nowMs(): number {
  return Date.now();
}

function coarseReason(error: unknown): string {
  const text =
    error instanceof Error
      ? `${error.name} ${error.message}`.toLowerCase()
      : String(error).toLowerCase();
  if (/timeout|timed out|aborted/.test(text)) return "timeout";
  if (/401|403|unauthor|forbidden|auth/.test(text)) return "auth";
  if (/econn|enotfound|network|connection|fetch failed|socket/.test(text)) return "connection";
  return "";
}

function logDiagnostic(scope: string, error: unknown, reason: string): void {
  const errorName = error instanceof Error ? error.name : typeof error;
  console.warn(
    JSON.stringify({
      scope,
      error: errorName,
      ...(reason ? { reason } : {}),
    }),
  );
}

async function checkGroq(): Promise<IntegrationStatus> {
  const started = nowMs();
  try {
    getServerEnv();
    // Minimal server-side completion; no user content.
    const modelId = process.env.GROQ_HEALTHCHECK_MODEL ?? "openai/gpt-oss-20b";
    const result = await generateText({
      model: groq(modelId),
      prompt: "Reply with: ok",
      maxOutputTokens: 256,
    });
    const text = (result.text ?? "").trim();
    return {
      ok: true,
      latencyMs: nowMs() - started,
      message: text.length > 0 ? `Groq response received (${modelId})` : `Groq API reachable (${modelId}, empty text)`,
    };
  } catch (error) {
    const reason = coarseReason(error);
    logDiagnostic("groq", error, reason);
    return {
      ok: false,
      latencyMs: nowMs() - started,
      message: reason ? `Groq check failed: ${reason}` : "Groq check failed",
    };
  }
}

async function checkWeaviate(): Promise<IntegrationStatus> {
  const started = nowMs();
  let client: Awaited<ReturnType<typeof weaviate.connectToWeaviateCloud>> | null = null;
  try {
    const env = getServerEnv();
    client = await weaviate.connectToWeaviateCloud(env.WEAVIATE_URL, {
      authCredentials: new weaviate.ApiKey(env.WEAVIATE_API_KEY),
      skipInitChecks: true,
    });
    const ready = await client.isReady();
    if (!ready) {
      return {
        ok: false,
        latencyMs: nowMs() - started,
        message: "Weaviate is not ready",
      };
    }
    // Lightweight metadata read to confirm authenticated access.
    await client.getMeta();
    return {
      ok: true,
      latencyMs: nowMs() - started,
      message: "Weaviate ready",
    };
  } catch (error) {
    const reason = coarseReason(error);
    logDiagnostic("weaviate", error, reason);
    return {
      ok: false,
      latencyMs: nowMs() - started,
      message: reason ? `Weaviate check failed: ${reason}` : "Weaviate check failed",
    };
  } finally {
    if (client) {
      try {
        await client.close();
      } catch {
        // ignore close errors
      }
    }
  }
}

export async function getHealthSnapshot(options?: {
  includeGroq?: boolean;
  includeWeaviate?: boolean;
}): Promise<HealthSnapshot> {
  await connection();
  const includeGroq = options?.includeGroq ?? true;
  const includeWeaviate = options?.includeWeaviate ?? true;

  const [groqStatus, weaviateStatus] = await Promise.all([
    includeGroq
      ? checkGroq()
      : Promise.resolve({ ok: false, latencyMs: 0, message: "Skipped" }),
    includeWeaviate
      ? checkWeaviate()
      : Promise.resolve({ ok: false, latencyMs: 0, message: "Skipped" }),
  ]);

  const checks = { groq: groqStatus, weaviate: weaviateStatus };
  const ok =
    (includeGroq ? checks.groq.ok : true) &&
    (includeWeaviate ? checks.weaviate.ok : true);

  return {
    ok,
    timestamp: new Date().toISOString(),
    checks,
  };
}
