// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MockFlightResultsPreview } from "./mock-flight-results-preview";

afterEach(() => {
  cleanup();
});

describe("MockFlightResultsPreview demo disclosure", () => {
  it("shows the mock-data label and sample-data disclaimer", () => {
    render(<MockFlightResultsPreview />);

    expect(
      screen.getByText("Sample data only — not live availability or pricing"),
    ).toBeTruthy();
    expect(screen.getByText(/static demo data/i)).toBeTruthy();
    expect(screen.getByText(/no real-time availability/i)).toBeTruthy();
    expect(screen.getByText("AI 101")).toBeTruthy();
  });
});
