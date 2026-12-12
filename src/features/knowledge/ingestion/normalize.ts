export function normalizeText(input: string): string {
  const unified = input
    .normalize("NFC")
    .replace(/\r\n?/gu, "\n")
    .replace(/\u00a0/gu, " ");

  const withoutTrailingWhitespace = unified
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/u, ""))
    .join("\n");

  return withoutTrailingWhitespace.replace(/\n{3,}/gu, "\n\n").trim();
}
