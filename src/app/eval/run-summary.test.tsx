// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { buildRunSummary } from "@/features/evaluation/run-summary";

import { EvalRunSummary } from "./run-summary";

afterEach(cleanup);

const report = buildRunSummary([
  { category: "policy", latency: 100, outcome: "pass" },
  { category: "policy", latency: 200, outcome: "fail" },
  { category: "flight_search", latency: 300, outcome: "pass" },
  { category: "flight_search", latency: 400, outcome: "infrastructure" },
]);

function statValue(label: string): string | null {
  return (
    screen.getByText(label).parentElement?.querySelector("dd")?.textContent ??
    null
  );
}

describe("EvalRunSummary", () => {
  it("renders the fixture totals and category rows from the latency report", () => {
    render(
      <EvalRunSummary
        report={report}
        datasetVersion="2026-12-13.r1"
        modelId="openai/gpt-oss-20b"
        startedAt="2026-12-13T10:00:00.000Z"
        partial={false}
      />,
    );

    expect(screen.getByText("Run summary")).toBeTruthy();
    expect(screen.queryByText("Partial run")).toBeNull();

    expect(statValue("Total")).toBe("4");
    expect(statValue("Passed")).toBe("2");
    expect(statValue("Failed")).toBe("1");
    expect(statValue("Infrastructure")).toBe("1");
    expect(statValue("Quality success")).toBe("67%");
    expect(statValue("Dataset version")).toBe("2026-12-13.r1");
    expect(statValue("Run started")).toBe("2026-12-13 10:00:00 UTC");
    expect(statValue("Model")).toBe("openai/gpt-oss-20b");

    const overall = screen.getByRole("row", { name: /Overall/ });
    const overallCells = within(overall).getAllByRole("cell");
    expect(overallCells.map((cell) => cell.textContent)).toEqual([
      "4",
      "2",
      "1",
      "1",
      "67%",
      "100 ms",
      "200 ms",
      "200 ms",
      "300 ms",
      "300 ms",
    ]);

    const policy = screen.getByRole("row", { name: /Policy/ });
    expect(
      within(policy)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([
      "2",
      "1",
      "1",
      "0",
      "50%",
      "100 ms",
      "150 ms",
      "100 ms",
      "200 ms",
      "200 ms",
    ]);

    const flights = screen.getByRole("row", { name: /Flight search/ });
    expect(
      within(flights)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([
      "2",
      "1",
      "0",
      "1",
      "100%",
      "300 ms",
      "300 ms",
      "300 ms",
      "300 ms",
      "300 ms",
    ]);
  });

  it("labels a partial run and renders em dashes for empty statistics", () => {
    render(
      <EvalRunSummary
        report={buildRunSummary([])}
        datasetVersion={null}
        modelId="openai/gpt-oss-20b"
        startedAt={null}
        partial
      />,
    );

    expect(screen.getByText("Partial run")).toBeTruthy();
    expect(statValue("Quality success")).toBe("—");
    expect(statValue("Dataset version")).toBe("—");
    expect(statValue("Run started")).toBe("—");
    expect(screen.queryByText("Policy")).toBeNull();
  });
});
