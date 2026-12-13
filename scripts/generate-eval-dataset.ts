import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { evalDatasetSchema } from "@/features/evaluation/dataset.schema";
import type { EvalDataset } from "@/features/evaluation/dataset.schema";

const REPO_ROOT = join(import.meta.dirname, "..");
const CANONICAL_PATH = join(REPO_ROOT, "data", "eval-dataset.json");
const PUBLIC_PATH = join(REPO_ROOT, "public", "eval-dataset.json");

/**
 * Regenerates `public/eval-dataset.json` from the canonical
 * `data/eval-dataset.json` so the eval runner always loads a single
 * hand-edited source of truth. The public copy is generated output and must
 * never be edited directly; `src/features/evaluation/dataset.test.ts` asserts
 * the two files stay in sync.
 */
function main(): void {
  const raw = readFileSync(CANONICAL_PATH, "utf8");
  const dataset: EvalDataset = evalDatasetSchema.parse(JSON.parse(raw));

  // Write the canonical bytes verbatim so public/eval-dataset.json stays
  // byte-identical with data/eval-dataset.json. The parse above guards a
  // broken or half-edited canonical file from being published.
  writeFileSync(PUBLIC_PATH, raw, "utf8");

  console.log(`generated ${PUBLIC_PATH} from ${CANONICAL_PATH} (${dataset.cases.length} cases, version ${dataset.version})`);
}

main();
