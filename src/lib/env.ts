import { z } from "zod";

const serverEnvSchema = z.object({
  GROQ_API_KEY: z.string().trim().min(1, "GROQ_API_KEY is required."),
  WEAVIATE_URL: z
    .string()
    .trim()
    .url("WEAVIATE_URL must be a valid URL."),
  WEAVIATE_API_KEY: z.string().trim().min(1, "WEAVIATE_API_KEY is required."),
  WEAVIATE_COLLECTION: z
    .string()
    .trim()
    .min(1, "WEAVIATE_COLLECTION is required."),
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
