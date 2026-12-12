import { describe, expect, it } from "vitest";

import { buildChunkId, sha256Hex, stableUuidFromHash } from "./hash";

describe("sha256Hex", () => {
  it("matches the known SHA-256 test vector for 'abc'", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("is deterministic and input-sensitive", () => {
    expect(sha256Hex("baggage")).toBe(sha256Hex("baggage"));
    expect(sha256Hex("baggage")).not.toBe(sha256Hex("baggage "));
  });
});

describe("stableUuidFromHash", () => {
  it("produces a version-4 variant UUID deterministically", () => {
    const hash = sha256Hex("chunk identity");
    const uuid = stableUuidFromHash(hash);

    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
    );
    expect(stableUuidFromHash(hash)).toBe(uuid);
    expect(stableUuidFromHash(sha256Hex("other"))).not.toBe(uuid);
  });
});

describe("buildChunkId", () => {
  it("is stable for identical source, section, and text", () => {
    const first = buildChunkId("source-a", "Baggage", "Maximum 7 kg");
    const second = buildChunkId("source-a", "Baggage", "Maximum 7 kg");

    expect(second).toBe(first);
  });

  it("changes when any identity component changes", () => {
    const base = buildChunkId("source-a", "Baggage", "Maximum 7 kg");

    expect(buildChunkId("source-b", "Baggage", "Maximum 7 kg")).not.toBe(base);
    expect(buildChunkId("source-a", "Check-in", "Maximum 7 kg")).not.toBe(base);
    expect(buildChunkId("source-a", "Baggage", "Maximum 10 kg")).not.toBe(base);
  });

  it("uses separators so shifted boundaries cannot collide", () => {
    expect(buildChunkId("ab", "c", "text")).not.toBe(
      buildChunkId("a", "bc", "text"),
    );
    expect(buildChunkId("source", "ab", "c")).not.toBe(
      buildChunkId("source", "a", "bc"),
    );
  });
});
