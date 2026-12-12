import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerEnv } from "@/lib/env";

const connectToWeaviateCloudMock = vi.fn();
const apiKeyMock = vi.fn();
const text2VecWeaviateMock = vi.fn();
const getServerEnvMock = vi.fn();
const isReadyMock = vi.fn();
const closeMock = vi.fn();
const existsMock = vi.fn();
const createMock = vi.fn();
const configGetMock = vi.fn();
const getCollectionMock = vi.fn();

vi.mock("weaviate-client", () => ({
  default: {
    connectToWeaviateCloud: (...args: unknown[]) =>
      connectToWeaviateCloudMock(...args),
    ApiKey: class ApiKey {
      constructor(key: string) {
        apiKeyMock(key);
      }
    },
    configure: {
      vectorizer: {
        text2VecWeaviate: (...args: unknown[]) =>
          text2VecWeaviateMock(...args),
      },
    },
  },
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: (...args: unknown[]) => getServerEnvMock(...args),
}));

import {
  assertVectorDimensions,
  ensureKnowledgeCollection,
  getWeaviateClient,
  KNOWLEDGE_COLLECTION_PROPERTIES,
  KNOWLEDGE_EMBEDDING_CONFIG,
  WeaviateCollectionConfigError,
  WeaviateConfigurationError,
  WeaviateConnectionError,
  WeaviateDimensionError,
  verifyKnowledgeCollectionConfig,
  withWeaviateClient,
  type WeaviateClientInstance,
} from "./client";

const validEnv: ServerEnv = {
  GROQ_API_KEY: "test-groq-key",
  WEAVIATE_URL: "https://example.weaviate.cloud",
  WEAVIATE_API_KEY: "test-weaviate-key",
  WEAVIATE_COLLECTION: "AirIndiaKnowledge",
};

const mockClient = {
  isReady: isReadyMock,
  close: closeMock,
  collections: {
    exists: existsMock,
    create: createMock,
    get: getCollectionMock,
  },
} as unknown as WeaviateClientInstance;

type MutableCollectionConfig = {
  vectorizers: Record<
    string,
    {
      vectorizer: {
        name: string;
        config: { model?: string; dimensions?: number };
      };
      properties?: string[];
      indexConfig?: { distance?: string };
    }
  >;
};

function validCollectionConfig(): MutableCollectionConfig {
  return {
    vectorizers: {
      default: {
        vectorizer: {
          name: KNOWLEDGE_EMBEDDING_CONFIG.vectorizer,
          config: {
            model: KNOWLEDGE_EMBEDDING_CONFIG.model,
            dimensions: KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
          },
        },
        properties: [...KNOWLEDGE_EMBEDDING_CONFIG.vectorizedProperties],
        indexConfig: { distance: KNOWLEDGE_EMBEDDING_CONFIG.distance },
      },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getServerEnvMock.mockReturnValue(validEnv);
  connectToWeaviateCloudMock.mockResolvedValue(mockClient);
  isReadyMock.mockResolvedValue(true);
  closeMock.mockResolvedValue(undefined);
  existsMock.mockResolvedValue(false);
  createMock.mockResolvedValue(undefined);
  configGetMock.mockResolvedValue(validCollectionConfig());
  getCollectionMock.mockReturnValue({ config: { get: configGetMock } });
  text2VecWeaviateMock.mockReturnValue({ kind: "vectorizer-config" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getWeaviateClient", () => {
  it("initializes a client with server-only credentials", async () => {
    const client = await getWeaviateClient();

    expect(client).toBe(mockClient);
    expect(apiKeyMock).toHaveBeenCalledWith(validEnv.WEAVIATE_API_KEY);
    expect(connectToWeaviateCloudMock).toHaveBeenCalledWith(
      validEnv.WEAVIATE_URL,
      expect.objectContaining({
        skipInitChecks: true,
        authCredentials: expect.anything(),
      }),
    );
    expect(isReadyMock).toHaveBeenCalledTimes(1);
  });

  it("fails with WeaviateConfigurationError when server config is invalid", async () => {
    getServerEnvMock.mockImplementation(() => {
      throw new Error("missing configuration");
    });

    await expect(getWeaviateClient()).rejects.toBeInstanceOf(
      WeaviateConfigurationError,
    );
    expect(connectToWeaviateCloudMock).not.toHaveBeenCalled();
  });

  it("wraps connection failures without leaking credentials", async () => {
    connectToWeaviateCloudMock.mockRejectedValue(
      new Error(`auth failed for ${validEnv.WEAVIATE_API_KEY}`),
    );

    const error = await getWeaviateClient().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WeaviateConnectionError);
    expect((error as Error).message).toMatch(/Unable to connect to Weaviate/);
    expect((error as Error).message).not.toContain(validEnv.WEAVIATE_API_KEY);
  });

  it("closes the client and fails when Weaviate is not ready", async () => {
    isReadyMock.mockResolvedValue(false);

    await expect(getWeaviateClient()).rejects.toBeInstanceOf(
      WeaviateConnectionError,
    );
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it("closes the client when the readiness check throws", async () => {
    isReadyMock.mockRejectedValue(new Error("timeout"));

    await expect(getWeaviateClient()).rejects.toBeInstanceOf(
      WeaviateConnectionError,
    );
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});

describe("withWeaviateClient", () => {
  it("passes the client to the operation and closes it afterwards", async () => {
    const operation = vi.fn().mockResolvedValue("result");

    const result = await withWeaviateClient(operation);

    expect(result).toBe("result");
    expect(operation).toHaveBeenCalledWith(mockClient);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it("closes the client when the operation throws", async () => {
    await expect(
      withWeaviateClient(() => Promise.reject(new Error("operation failed"))),
    ).rejects.toThrowError("operation failed");

    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});

describe("verifyKnowledgeCollectionConfig", () => {
  it("returns the verified configuration when it matches", () => {
    const result = verifyKnowledgeCollectionConfig(
      validCollectionConfig(),
      "AirIndiaKnowledge",
    );

    expect(result).toEqual({
      vectorizer: KNOWLEDGE_EMBEDDING_CONFIG.vectorizer,
      model: KNOWLEDGE_EMBEDDING_CONFIG.model,
      dimensions: KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
      distance: KNOWLEDGE_EMBEDDING_CONFIG.distance,
      vectorizedProperties: [...KNOWLEDGE_EMBEDDING_CONFIG.vectorizedProperties],
    });
  });

  it("rejects a different vectorizer", () => {
    const config = validCollectionConfig();
    config.vectorizers.default.vectorizer.name = "text2vec-openai";

    expect(() =>
      verifyKnowledgeCollectionConfig(config, "AirIndiaKnowledge"),
    ).toThrowError(WeaviateCollectionConfigError);
  });

  it("rejects a different embedding model", () => {
    const config = validCollectionConfig();
    config.vectorizers.default.vectorizer.config.model =
      "Snowflake/snowflake-arctic-embed-m-v1.5";

    expect(() =>
      verifyKnowledgeCollectionConfig(config, "AirIndiaKnowledge"),
    ).toThrowError(/expected "Snowflake\/snowflake-arctic-embed-l-v2.0"/);
  });

  it("rejects mismatched vector dimensions", () => {
    const config = validCollectionConfig();
    config.vectorizers.default.vectorizer.config.dimensions = 768;

    expect(() =>
      verifyKnowledgeCollectionConfig(config, "AirIndiaKnowledge"),
    ).toThrowError(/uses 768 dimensions, expected 1024/);
  });

  it("rejects a non-cosine distance", () => {
    const config = validCollectionConfig();
    config.vectorizers.default.indexConfig = { distance: "l2-squared" };

    expect(() =>
      verifyKnowledgeCollectionConfig(config, "AirIndiaKnowledge"),
    ).toThrowError(/uses distance "l2-squared", expected "cosine"/);
  });

  it("rejects collections that vectorize extra properties", () => {
    const config = validCollectionConfig();
    config.vectorizers.default.properties = ["text", "source_title"];

    expect(() =>
      verifyKnowledgeCollectionConfig(config, "AirIndiaKnowledge"),
    ).toThrowError(WeaviateCollectionConfigError);
  });

  it("rejects a malformed configuration", () => {
    expect(() =>
      verifyKnowledgeCollectionConfig({}, "AirIndiaKnowledge"),
    ).toThrowError(WeaviateCollectionConfigError);
  });

  it("rejects a configuration without a default vector", () => {
    expect(() =>
      verifyKnowledgeCollectionConfig({ vectorizers: {} }, "AirIndiaKnowledge"),
    ).toThrowError(/has no default vector configuration/);
  });
});

describe("assertVectorDimensions", () => {
  it("accepts a vector with the configured dimensions", () => {
    const vector = new Array(KNOWLEDGE_EMBEDDING_CONFIG.dimensions).fill(0);

    expect(() => assertVectorDimensions(vector)).not.toThrow();
  });

  it("rejects a vector with the wrong dimensions", () => {
    const vector = new Array(768).fill(0);

    expect(() => assertVectorDimensions(vector)).toThrowError(
      WeaviateDimensionError,
    );
    expect(() => assertVectorDimensions(vector)).toThrowError(
      /expected 1024, received 768/,
    );
  });

  it("rejects a non-array vector", () => {
    expect(() => assertVectorDimensions("not-a-vector")).toThrowError(
      /received not an array/,
    );
  });
});

describe("ensureKnowledgeCollection", () => {
  it("creates the collection with the verified embedding configuration", async () => {
    existsMock.mockResolvedValue(false);

    const result = await ensureKnowledgeCollection(mockClient);

    expect(result).toMatchObject({
      name: validEnv.WEAVIATE_COLLECTION,
      created: true,
      model: KNOWLEDGE_EMBEDDING_CONFIG.model,
      dimensions: KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
      distance: KNOWLEDGE_EMBEDDING_CONFIG.distance,
    });
    expect(text2VecWeaviateMock).toHaveBeenCalledWith({
      model: KNOWLEDGE_EMBEDDING_CONFIG.model,
      dimensions: KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
      sourceProperties: [...KNOWLEDGE_EMBEDDING_CONFIG.vectorizedProperties],
    });
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: validEnv.WEAVIATE_COLLECTION,
        vectorizers: { kind: "vectorizer-config" },
        properties: KNOWLEDGE_COLLECTION_PROPERTIES.map((name) => ({
          name,
          dataType: "text",
        })),
      }),
    );
  });

  it("reuses an existing collection whose configuration matches", async () => {
    existsMock.mockResolvedValue(true);

    const result = await ensureKnowledgeCollection(mockClient);

    expect(result.created).toBe(false);
    expect(createMock).not.toHaveBeenCalled();
    expect(text2VecWeaviateMock).not.toHaveBeenCalled();
  });

  it("canonicalizes lowercase collection names to Weaviate's convention", async () => {
    existsMock.mockResolvedValue(false);

    const result = await ensureKnowledgeCollection(mockClient, {
      name: "air_india_knowledge",
    });

    expect(result.name).toBe("Air_india_knowledge");
    expect(existsMock).toHaveBeenCalledWith("Air_india_knowledge");
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Air_india_knowledge" }),
    );
    expect(getCollectionMock).toHaveBeenCalledWith("Air_india_knowledge");
  });

  it("fails visibly when an existing collection has a different configuration", async () => {
    existsMock.mockResolvedValue(true);
    const config = validCollectionConfig();
    config.vectorizers.default.vectorizer.config.dimensions = 768;
    configGetMock.mockResolvedValue(config);

    await expect(ensureKnowledgeCollection(mockClient)).rejects.toBeInstanceOf(
      WeaviateCollectionConfigError,
    );
    expect(createMock).not.toHaveBeenCalled();
  });

  it("wraps collection access failures as connection errors", async () => {
    existsMock.mockRejectedValue(new Error("unauthorized"));

    await expect(ensureKnowledgeCollection(mockClient)).rejects.toBeInstanceOf(
      WeaviateConnectionError,
    );
  });

  it("wraps collection creation failures as connection errors", async () => {
    existsMock.mockResolvedValue(false);
    createMock.mockRejectedValue(new Error("auth failed"));

    await expect(ensureKnowledgeCollection(mockClient)).rejects.toBeInstanceOf(
      WeaviateConnectionError,
    );
  });

  it("wraps configuration read failures as connection errors", async () => {
    existsMock.mockResolvedValue(true);
    configGetMock.mockRejectedValue(new Error("timeout"));

    await expect(ensureKnowledgeCollection(mockClient)).rejects.toBeInstanceOf(
      WeaviateConnectionError,
    );
  });

  it("fails with WeaviateConfigurationError when server config is invalid", async () => {
    getServerEnvMock.mockImplementation(() => {
      throw new Error("missing configuration");
    });

    await expect(ensureKnowledgeCollection(mockClient)).rejects.toBeInstanceOf(
      WeaviateConfigurationError,
    );
    expect(existsMock).not.toHaveBeenCalled();
  });
});

describe("credential boundaries", () => {
  it("reads credentials only through the server environment module", () => {
    const source = readFileSync(new URL("./client.ts", import.meta.url), "utf8");

    expect(source).toMatch(/getServerEnv/);
    expect(source).not.toMatch(/NEXT_PUBLIC_/);
  });
});
