import { beforeEach, describe, expect, it, vi } from "vitest";

const generateTextMock = vi.fn();
const connectToWeaviateCloudMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
}));

vi.mock("@ai-sdk/groq", () => ({
  groq: (model: string) => ({ provider: "groq", model }),
}));

vi.mock("next/server", () => ({
  connection: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("weaviate-client", () => ({
  default: {
    connectToWeaviateCloud: (...args: unknown[]) => connectToWeaviateCloudMock(...args),
    ApiKey: class ApiKey {
      value: string;
      constructor(value: string) {
        this.value = value;
      }
    },
  },
}));

import { getHealthSnapshot } from "./health";

const validEnv = {
  GROQ_API_KEY: "test-groq-key",
  WEAVIATE_URL: "https://example.weaviate.cloud",
  WEAVIATE_API_KEY: "test-weaviate-key",
  WEAVIATE_COLLECTION: "AirIndiaKnowledge",
};

describe("getHealthSnapshot", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.GROQ_HEALTHCHECK_MODEL;
    process.env.GROQ_API_KEY = validEnv.GROQ_API_KEY;
    process.env.WEAVIATE_URL = validEnv.WEAVIATE_URL;
    process.env.WEAVIATE_API_KEY = validEnv.WEAVIATE_API_KEY;
    process.env.WEAVIATE_COLLECTION = validEnv.WEAVIATE_COLLECTION;
  });

  it("returns ok when Groq and Weaviate checks pass", async () => {
    generateTextMock.mockResolvedValue({ text: "ok" });
    const close = vi.fn().mockResolvedValue(undefined);
    connectToWeaviateCloudMock.mockResolvedValue({
      isReady: vi.fn().mockResolvedValue(true),
      getMeta: vi.fn().mockResolvedValue({ version: "1.0.0" }),
      close,
    });

    const snapshot = await getHealthSnapshot();

    expect(snapshot.ok).toBe(true);
    expect(snapshot.checks.groq.ok).toBe(true);
    expect(snapshot.checks.weaviate.ok).toBe(true);
    expect(close).toHaveBeenCalled();
  });

  it("uses the selected Groq model for the SDK compatibility check", async () => {
    generateTextMock.mockResolvedValue({ text: "ok" });
    const close = vi.fn().mockResolvedValue(undefined);
    connectToWeaviateCloudMock.mockResolvedValue({
      isReady: vi.fn().mockResolvedValue(true),
      getMeta: vi.fn().mockResolvedValue({ version: "1.0.0" }),
      close,
    });

    await getHealthSnapshot({ includeWeaviate: true });

    expect(generateTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: { provider: "groq", model: "openai/gpt-oss-20b" },
        prompt: "Reply with: ok",
      }),
    );
  });

  it("returns degraded when Weaviate is not ready", async () => {
    generateTextMock.mockResolvedValue({ text: "ok" });
    connectToWeaviateCloudMock.mockResolvedValue({
      isReady: vi.fn().mockResolvedValue(false),
      getMeta: vi.fn(),
      close: vi.fn().mockResolvedValue(undefined),
    });

    const snapshot = await getHealthSnapshot();

    expect(snapshot.ok).toBe(false);
    expect(snapshot.checks.groq.ok).toBe(true);
    expect(snapshot.checks.weaviate.ok).toBe(false);
  });

  it("returns degraded when Groq fails", async () => {
    generateTextMock.mockRejectedValue(new Error("boom"));
    connectToWeaviateCloudMock.mockResolvedValue({
      isReady: vi.fn().mockResolvedValue(true),
      getMeta: vi.fn().mockResolvedValue({ version: "1.0.0" }),
      close: vi.fn().mockResolvedValue(undefined),
    });

    const snapshot = await getHealthSnapshot();

    expect(snapshot.ok).toBe(false);
    expect(snapshot.checks.groq.ok).toBe(false);
    expect(snapshot.checks.weaviate.ok).toBe(true);
  });
});
