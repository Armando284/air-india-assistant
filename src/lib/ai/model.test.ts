import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChatRequestMessage } from "@/features/chat/types";
import type { ServerEnv } from "@/lib/env";

const generateTextMock = vi.fn();
const groqMock = vi.fn();
const getServerEnvMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
}));

vi.mock("@ai-sdk/groq", () => ({
  groq: (...args: unknown[]) => groqMock(...args),
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: (...args: unknown[]) => getServerEnvMock(...args),
}));

import { generateAssistantResponse, DEFAULT_GROQ_MODEL } from "./model";

const validEnv: ServerEnv = {
  GROQ_API_KEY: "test-groq-key",
  WEAVIATE_URL: "https://example.weaviate.cloud",
  WEAVIATE_API_KEY: "test-weaviate-key",
  WEAVIATE_COLLECTION: "AirIndiaKnowledge",
};

const userMessage: ChatRequestMessage = {
  id: "msg-1",
  role: "user",
  content: "What is the cabin baggage allowance?",
  createdAt: "2026-12-11T00:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  generateTextMock.mockResolvedValue({ text: "Cabin baggage allowance is one piece." });
  groqMock.mockReturnValue({ provider: "groq", model: DEFAULT_GROQ_MODEL });
  getServerEnvMock.mockReturnValue(validEnv);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("generateAssistantResponse", () => {
  it("returns assistant content when the provider responds successfully", async () => {
    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-1",
    });

    expect(result).toEqual({ ok: true, content: "Cabin baggage allowance is one piece." });
    expect(groqMock).toHaveBeenCalledWith(DEFAULT_GROQ_MODEL);
    expect(generateTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: { provider: "groq", model: DEFAULT_GROQ_MODEL },
        system: expect.any(String),
        messages: [{ role: "user", content: userMessage.content }],
        maxOutputTokens: 1024,
      }),
    );
  });

  it("appends evidence context to the system prompt when provided", async () => {
    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-evidence",
      evidenceContext: "<evidence>\nGrounded chunk text.\n</evidence>",
    });

    expect(result.ok).toBe(true);
    expect(generateTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        system: expect.stringContaining("<evidence>\nGrounded chunk text."),
      }),
    );
  });

  it("returns missing_configuration when server configuration is invalid", async () => {
    getServerEnvMock.mockImplementation(() => {
      throw new Error("Missing or invalid server environment configuration");
    });

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-2",
    });

    expect(result).toEqual({
      ok: false,
      kind: "missing_configuration",
      message: "The assistant is temporarily unavailable. Please try again later.",
    });
    expect(generateTextMock).not.toHaveBeenCalled();
  });

  it("returns provider_unavailable when the provider call fails", async () => {
    generateTextMock.mockRejectedValue(new Error("Groq rate limited"));

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-3",
    });

    expect(result).toEqual({
      ok: false,
      kind: "provider_unavailable",
      message: "The assistant is temporarily unavailable. Please try again in a moment.",
    });
  });

  it("returns unexpected_error when the provider returns an empty response", async () => {
    generateTextMock.mockResolvedValue({ text: "" });

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-4",
    });

    expect(result).toEqual({
      ok: false,
      kind: "unexpected_error",
      message: "The assistant returned an empty response. Please try again.",
    });
  });

  it("marks the response as truncated when the model hits the output token limit", async () => {
    generateTextMock.mockResolvedValue({
      text: "Cabin baggage allowance is one piece.",
      finishReason: "length",
    });

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-5",
    });

    expect(result).toEqual({
      ok: true,
      content: "Cabin baggage allowance is one piece.",
      truncated: true,
    });
  });

  it("does not mark the response as truncated on a normal completion", async () => {
    generateTextMock.mockResolvedValue({
      text: "Cabin baggage allowance is one piece.",
      finishReason: "stop",
    });

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-6",
    });

    expect(result).toEqual({
      ok: true,
      content: "Cabin baggage allowance is one piece.",
    });
  });

  it("marks the response as truncated when generation is interrupted", async () => {
    generateTextMock.mockResolvedValue({
      text: "Cabin baggage allowance",
      finishReason: "interrupted",
    });

    const result = await generateAssistantResponse({
      messages: [userMessage],
      correlationId: "corr-7",
    });

    expect(result).toEqual({
      ok: true,
      content: "Cabin baggage allowance",
      truncated: true,
    });
  });
});
