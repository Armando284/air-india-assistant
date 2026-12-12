import { describe, expect, it } from "vitest";

import { CHUNK_MAX_CHARS, chunkSource } from "./chunk";
import { sha256Hex } from "./hash";
import type { KnowledgeChunk, KnowledgeSource } from "./types";

const options = { embeddingModel: "test-embedding-model" };

const baseSource: KnowledgeSource = {
  sourceId: "test-source",
  url: "https://example.com/policy",
  title: "Test Policy",
  language: "en",
  retrievedAt: "2026-12-12",
  sections: [
    {
      heading: "Domestic flights",
      body: "First paragraph.\n\nSecond paragraph.",
    },
  ],
};

function bodyOf(chunk: KnowledgeChunk): string {
  if (chunk.sectionTitle.length === 0) {
    return chunk.text;
  }

  return chunk.text.slice(chunk.sectionTitle.length + 2);
}

function makeSource(body: string): KnowledgeSource {
  return {
    ...baseSource,
    sections: [{ heading: "Long section", body }],
  };
}

describe("chunkSource", () => {
  it("retains source provenance metadata on every chunk", () => {
    const [chunk] = chunkSource(baseSource, options);

    expect(chunk).toMatchObject({
      sourceId: "test-source",
      sourceUrl: "https://example.com/policy",
      sourceTitle: "Test Policy",
      retrievedAt: "2026-12-12",
      sectionTitle: "Domestic flights",
      language: "en",
      embeddingModel: "test-embedding-model",
    });
    expect(chunk.text).toContain("First paragraph.");
    expect(chunk.text).toContain("Second paragraph.");
  });

  it("stores a content hash of the exact embedded text", () => {
    const [chunk] = chunkSource(baseSource, options);

    expect(chunk.contentHash).toHaveLength(64);
    expect(chunk.contentHash).toBe(sha256Hex(chunk.text));
  });

  it("generates stable UUID chunk IDs from source identity and content", () => {
    const first = chunkSource(baseSource, options);
    const second = chunkSource(baseSource, options);

    expect(second.map((chunk) => chunk.chunkId)).toEqual(
      first.map((chunk) => chunk.chunkId),
    );
    expect(first[0].chunkId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
  });

  it("changes chunk IDs when content changes", () => {
    const [original] = chunkSource(baseSource, options);
    const [changed] = chunkSource(
      {
        ...baseSource,
        sections: [
          {
            heading: "Domestic flights",
            body: "First paragraph changed.\n\nSecond paragraph.",
          },
        ],
      },
      options,
    );

    expect(changed.chunkId).not.toBe(original.chunkId);
    expect(changed.contentHash).not.toBe(original.contentHash);
  });

  it("keeps chunk bodies within the configured maximum", () => {
    const body = Array.from(
      { length: 12 },
      (_, index) => `Paragraph ${index + 1} with enough text to fill space.`,
    ).join("\n\n");
    const chunks = chunkSource(makeSource(body), { ...options, maxChars: 80 });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(bodyOf(chunk).length).toBeLessThanOrEqual(80);
      expect(chunk.text.length).toBeLessThanOrEqual(80);
    }
  });

  it("hard-splits a single oversized line", () => {
    const body = Array.from(
      { length: 250 },
      (_, index) => String.fromCharCode(97 + (index % 26)),
    ).join("");
    const chunks = chunkSource(makeSource(body), {
      ...options,
      maxChars: 100,
    });

    expect(chunks.map((chunk) => bodyOf(chunk).length)).toEqual([86, 86, 78]);
  });

  it("deduplicates identical chunks within a source", () => {
    const source: KnowledgeSource = {
      ...baseSource,
      sections: [
        { heading: "Same heading", body: "Same body." },
        { heading: "Same heading", body: "Same body." },
      ],
    };

    expect(chunkSource(source, options)).toHaveLength(1);
  });

  it("reserves room for the section heading", () => {
    const body = "A".repeat(CHUNK_MAX_CHARS);
    const chunks = chunkSource(makeSource(body), options);

    for (const chunk of chunks) {
      expect(chunk.text.startsWith("Long section\n\n")).toBe(true);
      expect(chunk.text.length).toBeLessThanOrEqual(CHUNK_MAX_CHARS);
    }
    expect(chunks.length).toBeGreaterThan(1);
  });
});
