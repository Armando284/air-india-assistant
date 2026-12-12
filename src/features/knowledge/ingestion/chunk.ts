import { buildChunkId, sha256Hex } from "./hash";
import { normalizeText } from "./normalize";
import type { KnowledgeChunk, KnowledgeSource } from "./types";

export const CHUNK_MAX_CHARS = 1200;

export type ChunkSourceOptions = {
  embeddingModel: string;
  maxChars?: number;
};

function splitBlocks(body: string): string[] {
  return body
    .split(/\n{2,}/u)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

function hardSplitLine(line: string, maxChars: number): string[] {
  const pieces: string[] = [];

  for (let start = 0; start < line.length; start += maxChars) {
    const piece = line.slice(start, start + maxChars).trim();
    if (piece.length > 0) {
      pieces.push(piece);
    }
  }

  return pieces;
}

function splitOversizedBlock(block: string, maxChars: number): string[] {
  const units: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim().length > 0) {
      units.push(current.trim());
      current = "";
    }
  };

  for (const line of block.split("\n")) {
    if (line.length > maxChars) {
      flush();
      units.push(...hardSplitLine(line, maxChars));
      continue;
    }

    const candidate = current.length > 0 ? `${current}\n${line}` : line;
    if (candidate.length > maxChars) {
      flush();
      current = line;
    } else {
      current = candidate;
    }
  }

  flush();
  return units;
}

function packBlocks(blocks: readonly string[], maxChars: number): string[] {
  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.length > 0) {
      chunks.push(current);
      current = "";
    }
  };

  for (const block of blocks) {
    const units =
      block.length > maxChars ? splitOversizedBlock(block, maxChars) : [block];

    for (const unit of units) {
      const candidate = current.length > 0 ? `${current}\n\n${unit}` : unit;
      if (candidate.length > maxChars) {
        flush();
        current = unit;
      } else {
        current = candidate;
      }
    }
  }

  flush();
  return chunks;
}

export function chunkSource(
  source: KnowledgeSource,
  options: ChunkSourceOptions,
): KnowledgeChunk[] {
  const maxChars = options.maxChars ?? CHUNK_MAX_CHARS;
  const chunks: KnowledgeChunk[] = [];
  const seenChunkIds = new Set<string>();

  for (const section of source.sections) {
    const heading = normalizeText(section.heading);
    const body = normalizeText(section.body);
    const blocks = splitBlocks(body);

    if (blocks.length === 0) {
      continue;
    }

    const bodyBudget =
      heading.length > 0
        ? Math.max(1, maxChars - heading.length - 2)
        : maxChars;

    for (const piece of packBlocks(blocks, bodyBudget)) {
      const text = heading.length > 0 ? `${heading}\n\n${piece}` : piece;
      const chunkId = buildChunkId(source.sourceId, heading, text);

      if (seenChunkIds.has(chunkId)) {
        continue;
      }

      seenChunkIds.add(chunkId);

      chunks.push({
        chunkId,
        sourceId: source.sourceId,
        sourceUrl: source.url,
        sourceTitle: source.title,
        retrievedAt: source.retrievedAt,
        contentHash: sha256Hex(text),
        sectionTitle: heading,
        language: source.language,
        text,
        embeddingModel: options.embeddingModel,
      });
    }
  }

  return chunks;
}
