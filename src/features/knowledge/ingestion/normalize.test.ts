import { describe, expect, it } from "vitest";

import { normalizeText } from "./normalize";

describe("normalizeText", () => {
  it("unifies line endings", () => {
    expect(normalizeText("Line one\r\nLine two\rLine three")).toBe(
      "Line one\nLine two\nLine three",
    );
  });

  it("replaces non-breaking spaces", () => {
    expect(normalizeText("7\u00a0kg / 15\u00a0lb")).toBe("7 kg / 15 lb");
  });

  it("trims trailing whitespace but preserves indentation", () => {
    expect(normalizeText("Heading\n  - Item\t  \n\n")).toBe(
      "Heading\n  - Item",
    );
  });

  it("collapses excessive blank lines", () => {
    expect(normalizeText("A\n\n\n\nB")).toBe("A\n\nB");
  });

  it("preserves list markers, numbers, units, and qualifiers", () => {
    const input =
      "- Economy Classic: 20 kg / 44 lb\n- Up to 2 pieces when the allowance is 25 kg or more";

    expect(normalizeText(input)).toBe(input);
  });

  it("composes unicode canonical forms (NFC)", () => {
    const decomposed = "Café"; // e + combining acute accent
    const normalized = normalizeText(decomposed);

    expect(normalized).toBe("Café");
    expect(normalized.length).toBe(4);
  });

  it("reduces empty and whitespace-only input to an empty string", () => {
    expect(normalizeText("")).toBe("");
    expect(normalizeText("  \n\n\t ")).toBe("");
  });

  it("is idempotent", () => {
    const input = "  Heading\r\n\r\n\r\n- 15 kg\t \n\n";
    const once = normalizeText(input);

    expect(normalizeText(once)).toBe(once);
  });
});
