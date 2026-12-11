import { z } from "zod";

const serverEnvSchema = z.object({
  GROQ_API_KEY: z.string().trim().min(1, "GROQ_API_KEY is required."),
  QDRANT_URL: z
    .string()
    .trim()
    .url("QDRANT_URL must be a valid URL."),
  QDRANT_API_KEY: z.string().trim().min(1, "QDRANT_API_KEY is required."),
  QDRANT_COLLECTION: z
    .string()
    .trim()
    .min(1, "QDRANT_COLLECTION is required."),
  EMBEDDING_PROVIDER: z
    .string()
    .trim()
    .min(1, "EMBEDDING_PROVIDER is required."),
  EMBEDDING_MODEL: z.string().trim().min(1, "EMBEDDING_MODEL is required."),
  EMBEDDING_API_KEY: z
    .string()
    .trim()
    .min(1, "EMBEDDING_API_KEY is required."),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class ServerEnvValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServerEnvValidationError";
  }
}

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "environment";
      return `- ${path}: ${issue.message}`;
    })
    .join("\n");
}

export function parseServerEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);

  if (!parsed.success) {
    const details = formatZodIssues(parsed.error);
    throw new ServerEnvValidationError(
      `Missing or invalid server environment configuration:\n${details}`,
    );
  }

  return parsed.data;
}

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = parseServerEnv(process.env);
  return cachedEnv;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}
