import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { KnowledgeSource } from "./types";

const sourceIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;

const sourceFileSchema = z.object({
  sourceId: z.string().regex(sourceIdPattern, "must be a lowercase kebab-case identifier"),
  url: z.string().url("must be a valid URL"),
  title: z.string().min(1, "is required"),
  language: z.string().min(2, "must be a language code"),
  retrievedAt: z
    .string()
    .regex(datePattern, "must use YYYY-MM-DD format")
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    }, "must be a valid date"),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1, "is required"),
        paragraphs: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
});

export class KnowledgeSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KnowledgeSourceError";
  }
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "source";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}

export async function loadKnowledgeSources(
  directory = "data/knowledge",
): Promise<KnowledgeSource[]> {
  let entries: string[];

  try {
    entries = await readdir(directory);
  } catch {
    throw new KnowledgeSourceError(
      `Unable to read knowledge source directory "${directory}".`,
    );
  }

  const files = entries.filter((entry) => entry.endsWith(".json")).sort();

  if (files.length === 0) {
    throw new KnowledgeSourceError(
      `No knowledge source files found in "${directory}".`,
    );
  }

  const sources: KnowledgeSource[] = [];
  const seenSourceIds = new Set<string>();

  for (const file of files) {
    const path = join(directory, file);
    let raw: unknown;

    try {
      raw = JSON.parse(await readFile(path, "utf8"));
    } catch {
      throw new KnowledgeSourceError(
        `Unable to read or parse knowledge source "${path}".`,
      );
    }

    const parsed = sourceFileSchema.safeParse(raw);

    if (!parsed.success) {
      throw new KnowledgeSourceError(
        `Invalid knowledge source "${path}": ${formatIssues(parsed.error)}.`,
      );
    }

    if (seenSourceIds.has(parsed.data.sourceId)) {
      throw new KnowledgeSourceError(
        `Duplicate sourceId "${parsed.data.sourceId}" found in "${path}".`,
      );
    }

    seenSourceIds.add(parsed.data.sourceId);
    sources.push({
      sourceId: parsed.data.sourceId,
      url: parsed.data.url,
      title: parsed.data.title,
      language: parsed.data.language,
      retrievedAt: parsed.data.retrievedAt,
      sections: parsed.data.sections.map((section) => ({
        heading: section.heading,
        body: section.paragraphs.join("\n\n"),
      })),
    });
  }

  return sources;
}
