import { afterEach, describe, expect, it } from "vitest";

import {
  getServerEnv,
  parseServerEnv,
  resetServerEnvCache,
  ServerEnvValidationError,
} from "./env";

const validEnv = {
  GROQ_API_KEY: "test-groq-key",
  WEAVIATE_URL: "https://example.weaviate.cloud",
  WEAVIATE_API_KEY: "test-weaviate-key",
  WEAVIATE_COLLECTION: "AirIndiaKnowledge",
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
      parseServerEnv({ ...validEnv, WEAVIATE_URL: "not-a-url" }),
    ).toThrowError(/WEAVIATE_URL/);
  });

  it("does not expose or require NEXT_PUBLIC secret variables", () => {
    const parsed = parseServerEnv(validEnv);
    const keys = Object.keys(parsed);

    expect(keys.every((key) => !key.startsWith("NEXT_PUBLIC_"))).toBe(true);
  });

  it("rejects empty and whitespace-only required values", () => {
    expect(() =>
      parseServerEnv({ ...validEnv, GROQ_API_KEY: "" }),
    ).toThrowError(/GROQ_API_KEY/);
    expect(() =>
      parseServerEnv({ ...validEnv, WEAVIATE_API_KEY: "   " }),
    ).toThrowError(/WEAVIATE_API_KEY/);
    expect(() =>
      parseServerEnv({ ...validEnv, WEAVIATE_COLLECTION: "  " }),
    ).toThrowError(/WEAVIATE_COLLECTION/);
  });

  it("names every missing or invalid variable in one error", () => {
    const env: Record<string, string | undefined> = { ...validEnv };
    delete env.GROQ_API_KEY;
    delete env.WEAVIATE_URL;

    let message = "";
    try {
      parseServerEnv(env);
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }

    expect(message).toContain("GROQ_API_KEY");
    expect(message).toContain("WEAVIATE_URL");
  });

  it("never includes provided secret values in the error message", () => {
    let message = "";
    try {
      parseServerEnv({
        ...validEnv,
        GROQ_API_KEY: "super-secret-groq-value",
        WEAVIATE_API_KEY: "super-secret-weaviate-value",
        WEAVIATE_URL: "not-a-url",
      });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }

    expect(message).toContain("WEAVIATE_URL");
    expect(message).not.toContain("super-secret-groq-value");
    expect(message).not.toContain("super-secret-weaviate-value");
  });

  it("ignores unknown variables and trims surrounding whitespace", () => {
    const parsed = parseServerEnv({
      ...validEnv,
      EXTRA_UNRELATED: "ignored",
      WEAVIATE_URL: "  https://example.weaviate.cloud  ",
    });

    expect(parsed).toEqual(validEnv);
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(validEnv).sort());
  });
});

describe("getServerEnv", () => {
  it("fails fast when required server configuration is missing", () => {
    const original = process.env.WEAVIATE_API_KEY;
    delete process.env.WEAVIATE_API_KEY;
    resetServerEnvCache();

    try {
      expect(() => getServerEnv()).toThrowError(ServerEnvValidationError);
      expect(() => getServerEnv()).toThrowError(/WEAVIATE_API_KEY/);
    } finally {
      if (original === undefined) {
        delete process.env.WEAVIATE_API_KEY;
      } else {
        process.env.WEAVIATE_API_KEY = original;
      }
      resetServerEnvCache();
    }
  });
});
