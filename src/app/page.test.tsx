// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getHealthSnapshotMock = vi.fn();

vi.mock("@/lib/health", () => ({
  getHealthSnapshot: getHealthSnapshotMock,
}));

import Home from "./page";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Home page", () => {
  it("renders the chat and exactly one demo disclosure", () => {
    render(<Home />);

    expect(
      screen.getAllByRole("region", { name: "Demo disclosure" }),
    ).toHaveLength(1);
    expect(screen.getByText("Air India Assistant (Demo)")).toBeTruthy();
  });

  it("omits development panels and provider health calls", () => {
    render(<Home />);

    expect(screen.queryByText(/development integration check/i)).toBeNull();
    expect(screen.queryByText(/groq \+ weaviate status/i)).toBeNull();
    expect(screen.queryByText(/temporary ui preview/i)).toBeNull();
    expect(screen.queryByText(/sample flight results/i)).toBeNull();
    expect(getHealthSnapshotMock).not.toHaveBeenCalled();
  });
});
