import { createHash } from "node:crypto";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function stableUuidFromHash(hash: string): string {
  const characters = hash.slice(0, 32).split("");
  characters[12] = "4";
  characters[16] = ((parseInt(characters[16], 16) & 0x3) | 0x8).toString(16);
  const hex = characters.join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

export function buildChunkId(
  sourceId: string,
  sectionTitle: string,
  text: string,
): string {
  const identity = sha256Hex([sourceId, sectionTitle, text].join("\u0000"));
  return stableUuidFromHash(identity);
}
