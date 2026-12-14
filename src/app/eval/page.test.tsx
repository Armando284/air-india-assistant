// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import EvalPage from "./page";

const fetchMock = vi.fn();

const validDataset = {
  version: "test-1",
  cases: [
    {
      id: "p1",
      category: "policy",
      expectedIntent: "policy",
      turns: [
        {
          id: "t1",
          role: "user",
          content: "What is the cabin baggage allowance?",
          createdAt: "2026-12-12T10:00:00.000Z",
        },
      ],
      requiredFacts: ["7 kg"],
      expectedSourceIds: ["air-india-cabin-baggage-allowance"],
      forbiddenClaims: ["live inventory"],
    },
    {
      id: "p2",
      category: "policy",
      expectedIntent: "policy",
      turns: [
        {
          id: "t1",
          role: "user",
          content: "What is the checked baggage allowance?",
          createdAt: "2026-12-12T10:00:00.000Z",
        },
      ],
      requiredFacts: ["20 kg"],
      expectedSourceIds: ["air-india-checked-baggage-allowance"],
      forbiddenClaims: ["live inventory"],
    },
  ],
};

function chatResponse(options: {
  ok: boolean;
  content?: string;
  error?: string;
  status?: number;
  correlationId?: string;
}): Response {
  return new Response(
    JSON.stringify({
      ok: options.ok,
      content: options.content,
      error: options.error,
      correlationId: options.correlationId || "corr-test",
    }),
    {
      status: options.status ?? 200,
      headers: { "Content-Type": "application/json" },
    },
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("EvalPage", () => {
  it("shows an error and re-enables the button when the dataset fetch fails", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Network error"));

    render(<EvalPage />);

    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/Network error/)).toBeTruthy();
    });

    // Button is re-enabled (not disabled)
    const btn = screen.getByRole("button", { name: "Run evaluation" });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
    // No Cancel button shown
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("shows an error and re-enables the button when the dataset shape is invalid", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ version: "test-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<EvalPage />);

    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/unexpected shape|schema validation/)).toBeTruthy();
    });

    const btn = screen.getByRole("button", { name: "Run evaluation" });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it("records a mid-run case failure and continues with subsequent cases", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockRejectedValueOnce(new Error("Case 1 network failure"))
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "Economy passengers may carry one cabin bag up to 7 kg / 15 lb.",
          correlationId: "corr-2",
        }),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    // First case shows infrastructure failure
    await waitFor(() => {
      expect(screen.getByText(/Case 1 network failure/)).toBeTruthy();
    });

    // Both cases have result cards
    await waitFor(() => {
      expect(screen.getByText(/p1/)).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByText(/p2/)).toBeTruthy();
    });

    // First case is infrastructure
    expect(screen.getByText(/INFRASTRUCTURE/)).toBeTruthy();

    // Button re-enabled after run completes
    const btn = screen.getByRole("button", { name: "Run evaluation" });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
  });

  it("drives PASS/FAIL from the scorer, not json.ok", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      // json.ok=true but missing required fact "7 kg" -> scorer fails
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "Some unrelated answer.",
          correlationId: "corr-1",
        }),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/FAIL/)).toBeTruthy();
    });

    // The reason mentions the missing required fact
    expect(screen.getByText(/required_facts/)).toBeTruthy();
    expect(screen.getAllByText(/7 kg/).length).toBeGreaterThanOrEqual(2);
  });

  it("labels a 503 as infrastructure, not a wrong policy answer", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        chatResponse({
          ok: false,
          error: "Provider unavailable",
          status: 503,
          correlationId: "corr-503",
        }),
      )
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "Case 2 result.",
          correlationId: "corr-2",
        }),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/INFRASTRUCTURE/)).toBeTruthy();
    });

    expect(screen.getByText(/Provider unavailable/)).toBeTruthy();
    expect(screen.getByText(/corr-503/)).toBeTruthy();
  });

  it("cancellation stops further requests and keeps completed results", async () => {
    let resolveFirst: ((value: Response) => void) | undefined;
    let callCount = 0;

    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      callCount++;
      const signal = options?.signal;

      if (String(url).includes("/eval-dataset.json")) {
        return new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      // /api/chat — respects abort signal
      return new Promise<Response>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new Error("Aborted"));
          return;
        }
        const onAbort = () => reject(new Error("Aborted"));
        signal?.addEventListener("abort", onAbort, { once: true });

        if (callCount === 2) {
          resolveFirst = resolve;
        }
      });
    });

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    });

    // Resolve the first case
    act(() => {
      resolveFirst?.(
        chatResponse({
          ok: true,
          content: "Cabin baggage is 7 kg.",
          correlationId: "corr-1",
        }),
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    // First result is on screen with correlation id
    expect(screen.getByText(/p1/)).toBeTruthy();
    expect(screen.getByText(/corr-1/)).toBeTruthy();

    // Cancel while the second case is pending
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.getByText(/Run cancelled/)).toBeTruthy();
    });

    // Completed result remains on screen
    expect(screen.getByText("p1")).toBeTruthy();

    // Button is back to idle, no Cancel button
    const btn = screen.getByRole("button", { name: "Run evaluation" });
    expect((btn as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("does not send duplicate dataset requests while a run is active", async () => {
    let resolveFirst: ((value: Response) => void) | undefined;

    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      const signal = options?.signal;

      if (String(url).includes("/eval-dataset.json")) {
        return new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Promise<Response>((resolve) => {
        signal?.addEventListener("abort", () => {}, { once: true });
        resolveFirst = resolve;
      });
    });

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    });

    // Exactly one dataset fetch
    const datasetCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("/eval-dataset.json"),
    );
    expect(datasetCalls).toHaveLength(1);

    // Clean up: resolve and let it finish
    act(() => {
      resolveFirst?.(
        chatResponse({
          ok: true,
          content: "Done.",
          correlationId: "corr-1",
        }),
      );
    });
    await act(async () => {
      await Promise.resolve();
    });
  });
});
