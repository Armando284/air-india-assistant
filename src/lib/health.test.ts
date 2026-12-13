import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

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
  function mockWeaviateReady(): void {
    connectToWeaviateCloudMock.mockResolvedValue({
      isReady: vi.fn().mockResolvedValue(true),
      getMeta: vi.fn().mockResolvedValue({ version: "1.0.0" }),
      close: vi.fn().mockResolvedValue(undefined),
    });
  }

  function warnLogs(warn: MockInstance): string {
    return warn.mock.calls
      .map((call) => call.map((entry) => String(entry)).join(" "))
      .join("\n");
  }

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.GROQ_HEALTHCHECK_MODEL;
    process.env.GROQ_API_KEY = validEnv.GROQ_API_KEY;
    process.env.WEAVIATE_URL = validEnv.WEAVIATE_URL;
    process.env.WEAVIATE_API_KEY = validEnv.WEAVIATE_API_KEY;
    process.env.WEAVIATE_COLLECTION = validEnv.WEAVIATE_COLLECTION;
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it("sanitizes secrets, URLs, and model details from Groq failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sentinel = "sk-live-SENTINEL-123";
    generateTextMock.mockRejectedValue(
      new Error(
        `Groq request to https://api.groq.com failed for model openai/gpt-oss-20b using ${sentinel}`,
      ),
    );
    mockWeaviateReady();

    const snapshot = await getHealthSnapshot();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.checks.groq.ok).toBe(false);
    expect(snapshot.checks.groq.message).toBe("Groq check failed");
    for (const needle of [sentinel, "api.groq.com", "openai/gpt-oss-20b", "https://"]) {
      expect(serialized).not.toContain(needle);
    }

    const logs = warnLogs(warn);
    expect(warn).toHaveBeenCalled();
    expect(logs).toContain('"scope":"groq"');
    expect(logs).not.toContain(sentinel);
    expect(logs).not.toContain("api.groq.com");
  });

  it("classifies Groq timeouts without leaking details", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    generateTextMock.mockRejectedValue(new Error("request timed out after 5000ms"));
    mockWeaviateReady();

    const snapshot = await getHealthSnapshot();

    expect(snapshot.checks.groq.message).toBe("Groq check failed: timeout");
  });

  it("sanitizes secrets, URLs, and host details from Weaviate failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sentinel = "weaviate-key-SENTINEL-456";
    generateTextMock.mockResolvedValue({ text: "ok" });
    connectToWeaviateCloudMock.mockRejectedValue(
      new Error(
        `401 Unauthorized connecting to https://cluster.weaviate.cloud with ${sentinel}`,
      ),
    );

    const snapshot = await getHealthSnapshot();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.checks.weaviate.ok).toBe(false);
    expect(snapshot.checks.weaviate.message).toBe("Weaviate check failed: auth");
    for (const needle of [sentinel, "cluster.weaviate.cloud", "https://"]) {
      expect(serialized).not.toContain(needle);
    }

    const logs = warnLogs(warn);
    expect(logs).toContain('"scope":"weaviate"');
    expect(logs).toContain('"reason":"auth"');
    expect(logs).not.toContain(sentinel);
    expect(logs).not.toContain("cluster.weaviate.cloud");
  });

  it("classifies Weaviate connection errors", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    generateTextMock.mockResolvedValue({ text: "ok" });
    connectToWeaviateCloudMock.mockRejectedValue(
      new Error("connect ECONNREFUSED 127.0.0.1:8080"),
    );

    const snapshot = await getHealthSnapshot();

    expect(snapshot.checks.weaviate.message).toBe(
      "Weaviate check failed: connection",
    );
  });

  it("sanitizes non-Error throw values", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    generateTextMock.mockRejectedValue(
      "sk-live-SENTINEL-789 https://api.groq.com",
    );
    mockWeaviateReady();

    const snapshot = await getHealthSnapshot();

    expect(snapshot.checks.groq.message).toBe("Groq check failed");
    expect(JSON.stringify(snapshot)).not.toContain("SENTINEL");
  });
});
