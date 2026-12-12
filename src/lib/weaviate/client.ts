import weaviate from "weaviate-client";
import { z } from "zod";

import { getServerEnv } from "@/lib/env";

export type WeaviateClientInstance = Awaited<
  ReturnType<typeof weaviate.connectToWeaviateCloud>
>;

export const KNOWLEDGE_EMBEDDING_CONFIG = {
  vectorizer: "text2vec-weaviate",
  model: "Snowflake/snowflake-arctic-embed-l-v2.0",
  dimensions: 1024,
  distance: "cosine",
  vectorizedProperties: ["text"],
} as const;

export const KNOWLEDGE_COLLECTION_PROPERTIES = [
  "chunk_id",
  "source_id",
  "source_url",
  "source_title",
  "retrieved_at",
  "content_hash",
  "section_title",
  "language",
  "text",
  "embedding_model",
] as const;

export class WeaviateConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeaviateConfigurationError";
  }
}

export class WeaviateConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeaviateConnectionError";
  }
}

export class WeaviateCollectionConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeaviateCollectionConfigError";
  }
}

export class WeaviateDimensionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeaviateDimensionError";
  }
}

export type KnowledgeCollectionVerification = {
  vectorizer: string;
  model: string;
  dimensions: number;
  distance: string;
  vectorizedProperties: string[];
};

export type EnsureKnowledgeCollectionResult = KnowledgeCollectionVerification & {
  name: string;
  created: boolean;
};

const collectionConfigSchema = z.object({
  vectorizers: z.record(
    z.string(),
    z.object({
      vectorizer: z.object({
        name: z.string(),
        config: z
          .object({
            model: z.string().optional(),
            dimensions: z.number().optional(),
          })
          .optional(),
      }),
      properties: z.array(z.string()).optional(),
      indexConfig: z
        .object({
          distance: z.string().optional(),
        })
        .optional(),
    }),
  ),
});

function sortProperties(properties: readonly string[]): string[] {
  return [...properties].sort();
}

function normalizeCollectionName(name: string): string {
  if (name.length === 0) {
    return name;
  }

  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function assertVectorDimensions(
  vector: unknown,
  expected: number = KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
): asserts vector is number[] {
  if (!Array.isArray(vector) || vector.length !== expected) {
    const actual = Array.isArray(vector) ? vector.length : "not an array";
    throw new WeaviateDimensionError(
      `Embedding dimension mismatch: expected ${expected}, received ${actual}.`,
    );
  }
}

export function verifyKnowledgeCollectionConfig(
  config: unknown,
  collectionName: string,
): KnowledgeCollectionVerification {
  const parsed = collectionConfigSchema.safeParse(config);
  if (!parsed.success) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" returned an unexpected configuration.`,
    );
  }

  const vector = parsed.data.vectorizers.default;
  if (!vector) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" has no default vector configuration.`,
    );
  }

  const expected = KNOWLEDGE_EMBEDDING_CONFIG;

  if (vector.vectorizer.name !== expected.vectorizer) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" uses vectorizer "${vector.vectorizer.name}", expected "${expected.vectorizer}".`,
    );
  }

  const model = vector.vectorizer.config?.model;
  if (model !== expected.model) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" uses embedding model "${model ?? "unknown"}", expected "${expected.model}".`,
    );
  }

  const dimensions = vector.vectorizer.config?.dimensions;
  if (dimensions !== expected.dimensions) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" uses ${dimensions ?? "unknown"} dimensions, expected ${expected.dimensions}.`,
    );
  }

  const distance = vector.indexConfig?.distance;
  if (distance !== expected.distance) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" uses distance "${distance ?? "unknown"}", expected "${expected.distance}".`,
    );
  }

  const actualVectorized = sortProperties(vector.properties ?? []);
  const expectedVectorized = sortProperties(expected.vectorizedProperties);
  const matches =
    actualVectorized.length === expectedVectorized.length &&
    actualVectorized.every((property, index) => property === expectedVectorized[index]);

  if (!matches) {
    throw new WeaviateCollectionConfigError(
      `Collection "${collectionName}" vectorizes [${actualVectorized.join(", ")}], expected [${expectedVectorized.join(", ")}].`,
    );
  }

  return {
    vectorizer: vector.vectorizer.name,
    model,
    dimensions,
    distance,
    vectorizedProperties: actualVectorized,
  };
}

function readServerEnv(): ReturnType<typeof getServerEnv> {
  try {
    return getServerEnv();
  } catch {
    throw new WeaviateConfigurationError(
      "Weaviate configuration is missing or invalid.",
    );
  }
}

export async function getWeaviateClient(): Promise<WeaviateClientInstance> {
  const env = readServerEnv();

  let client: WeaviateClientInstance;
  try {
    client = await weaviate.connectToWeaviateCloud(env.WEAVIATE_URL, {
      authCredentials: new weaviate.ApiKey(env.WEAVIATE_API_KEY),
      skipInitChecks: true,
    });
  } catch {
    throw new WeaviateConnectionError("Unable to connect to Weaviate.");
  }

  try {
    const ready = await client.isReady();
    if (!ready) {
      throw new WeaviateConnectionError("Weaviate is not ready.");
    }
  } catch (error) {
    await client.close().catch(() => undefined);
    if (error instanceof WeaviateConnectionError) {
      throw error;
    }
    throw new WeaviateConnectionError("Unable to verify Weaviate availability.");
  }

  return client;
}

export async function withWeaviateClient<T>(
  operation: (client: WeaviateClientInstance) => Promise<T>,
): Promise<T> {
  const client = await getWeaviateClient();
  try {
    return await operation(client);
  } finally {
    await client.close().catch(() => undefined);
  }
}

export async function ensureKnowledgeCollection(
  client: WeaviateClientInstance,
  options?: { name?: string },
): Promise<EnsureKnowledgeCollectionResult> {
  const env = readServerEnv();
  const name = normalizeCollectionName(
    options?.name ?? env.WEAVIATE_COLLECTION,
  );

  let exists: boolean;
  try {
    exists = await client.collections.exists(name);
  } catch {
    throw new WeaviateConnectionError(
      `Unable to access Weaviate collection "${name}".`,
    );
  }

  let created = false;
  if (!exists) {
    try {
      await client.collections.create({
        name,
        vectorizers: weaviate.configure.vectorizer.text2VecWeaviate({
          model: KNOWLEDGE_EMBEDDING_CONFIG.model,
          dimensions: KNOWLEDGE_EMBEDDING_CONFIG.dimensions,
          sourceProperties: [...KNOWLEDGE_EMBEDDING_CONFIG.vectorizedProperties],
        }),
        properties: KNOWLEDGE_COLLECTION_PROPERTIES.map((property) => ({
          name: property,
          dataType: "text" as const,
        })),
      });
    } catch {
      throw new WeaviateConnectionError(
        `Unable to create Weaviate collection "${name}".`,
      );
    }
    created = true;
  }

  let config: unknown;
  try {
    config = await client.collections.get(name).config.get();
  } catch {
    throw new WeaviateConnectionError(
      `Unable to read Weaviate collection "${name}".`,
    );
  }

  const verification = verifyKnowledgeCollectionConfig(config, name);
  return { name, created, ...verification };
}
