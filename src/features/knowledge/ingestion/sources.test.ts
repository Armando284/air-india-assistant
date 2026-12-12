import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { KnowledgeSourceError, loadKnowledgeSources } from "./sources";

const validSource = {
  sourceId: "baggage-policy",
  url: "https://example.com/baggage",
  title: "Baggage Policy",
  language: "en",
  retrievedAt: "2026-12-12",
  sections: [
    { heading: "Domestic", paragraphs: ["First paragraph.", "Second paragraph."] },
  ],
};

const directories: string[] = [];

async function makeDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-sources-"));
  directories.push(directory);
  return directory;
}

async function writeSource(
  directory: string,
  fileName: string,
  value: unknown,
): Promise<void> {
  await writeFile(join(directory, fileName), JSON.stringify(value), "utf8");
}

afterEach(async () => {
  await Promise.all(
    directories.map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
  directories.length = 0;
});

describe("loadKnowledgeSources", () => {
  it("loads valid sources in deterministic file order", async () => {
    const directory = await makeDirectory();
    await writeSource(directory, "b.json", {
      ...validSource,
      sourceId: "second-source",
      title: "Second Source",
    });
    await writeSource(directory, "a.json", validSource);
    await writeFile(join(directory, "notes.txt"), "ignored", "utf8");

    const sources = await loadKnowledgeSources(directory);

    expect(sources.map((source) => source.sourceId)).toEqual([
      "baggage-policy",
      "second-source",
    ]);
    expect(sources[0].sections[0].body).toBe(
      "First paragraph.\n\nSecond paragraph.",
    );
  });

  it("fails when the directory does not exist", async () => {
    const directory = await makeDirectory();

    await expect(
      loadKnowledgeSources(join(directory, "missing")),
    ).rejects.toBeInstanceOf(KnowledgeSourceError);
  });

  it("fails when no source files are present", async () => {
    const directory = await makeDirectory();

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      "No knowledge source files found",
    );
  });

  it("fails on invalid JSON", async () => {
    const directory = await makeDirectory();
    await writeFile(join(directory, "broken.json"), "{", "utf8");

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      "Unable to read or parse",
    );
  });

  it("fails on schema violations with the file path", async () => {
    const directory = await makeDirectory();
    const withoutUrl = {
      sourceId: validSource.sourceId,
      title: validSource.title,
      language: validSource.language,
      retrievedAt: validSource.retrievedAt,
      sections: validSource.sections,
    };
    await writeSource(directory, "invalid.json", withoutUrl);

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      /Invalid knowledge source .*invalid\.json.*url/u,
    );
  });

  it("fails on duplicate source identifiers", async () => {
    const directory = await makeDirectory();
    await writeSource(directory, "a.json", validSource);
    await writeSource(directory, "b.json", validSource);

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      'Duplicate sourceId "baggage-policy"',
    );
  });

  it("rejects invalid retrieval dates", async () => {
    const directory = await makeDirectory();
    await writeSource(directory, "invalid-date.json", {
      ...validSource,
      retrievedAt: "2026-13-45",
    });

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      "must be a valid date",
    );
  });

  it("rejects retrieval dates that roll over to another day", async () => {
    const directory = await makeDirectory();
    await writeSource(directory, "rollover-date.json", {
      ...validSource,
      retrievedAt: "2026-02-30",
    });

    await expect(loadKnowledgeSources(directory)).rejects.toThrowError(
      "must be a valid date",
    );
  });
});
