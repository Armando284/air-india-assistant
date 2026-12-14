/**
 * Public, non-secret model configuration.
 *
 * Kept separate from `model.ts` so client components (for example the
 * evaluation dashboard) can display the model id without bundling the Groq
 * provider or server environment access.
 */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
