import { afterEach, describe, expect, it } from "vitest";

import {
  getServerEnv,
  parseServerEnv,
  resetServerEnvCache,
  ServerEnvValidationError,
} from "./env";

const validEnv = {
  GROQ_API_KEY: "test-groq-key",
  QDRANT_URL: "https://example.qdrant.io",
  QDRANT_API_KEY: "test-qdrant-key",
  QDRANT_COLLECTION: "air_india_knowledge",
  EMBEDDING_PROVIDER: "openai",
  EMBEDDING_MODEL: "text-embedding-3-small",
  EMBEDDING_API_KEY: "test-embedding-key",
};

afterEach(() => {
  resetServerEnvCache();
});

describe("parseServerEnv", () => {
  it("returns validated server environment values when configuration is complete", () => {
    expect(parseServerEnv(validEnv)).toEqual(validEnv);
  });

  it("throws a clear error when a required variable is missing", () => {
    const env: Record<string, string | undefined> = { ...validEnv };
    delete env.GROQ_API_KEY;

    expect(() => parseServerEnv(env)).toThrowError(ServerEnvValidationError);
    expect(() => parseServerEnv(env)).toThrowError(
      /Missing or invalid server environment configuration/,
    );
    expect(() => parseServerEnv(env)).toThrowError(/GROQ_API_KEY/);
  });

  it("throws a clear error when a URL variable is invalid", () => {
    expect(() =>
      parseServerEnv({ ...validEnv, QDRANT_URL: "not-a-url" }),
    ).toThrowError(/QDRANT_URL/);
  });

  it("does not expose or require NEXT_PUBLIC secret variables", () => {
    const parsed = parseServerEnv(validEnv);
    const keys = Object.keys(parsed);

    expect(keys.every((key) => !key.startsWith("NEXT_PUBLIC_"))).toBe(true);
  });
});

describe("getServerEnv", () => {
  it("fails fast when required server configuration is missing", () => {
    const original = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    resetServerEnvCache();

    try {
      expect(() => getServerEnv()).toThrowError(ServerEnvValidationError);
      expect(() => getServerEnv()).toThrowError(/GROQ_API_KEY/);
    } finally {
      if (original === undefined) {
        delete process.env.GROQ_API_KEY;
      } else {
        process.env.GROQ_API_KEY = original;
      }
      resetServerEnvCache();
    }
  });
});
