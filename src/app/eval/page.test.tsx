// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import EvalPage from "./page";

const fetchMock = vi.fn();

function statValue(label: string): string | null {
  return (
    screen.getByText(label).parentElement?.querySelector("dd")?.textContent ??
    null
  );
}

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
  sources?: Array<{ title: string; url: string; snippet?: string }>;
}): Response {
  return new Response(
    JSON.stringify({
      ok: options.ok,
      content: options.content,
      error: options.error,
      sources: options.sources,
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
  it("shows an empty state with no pass rate or latency before a run", () => {
    render(<EvalPage />);

    expect(screen.getByText("No evaluation run yet.")).toBeTruthy();
    expect(screen.queryByText("Run summary")).toBeNull();
    expect(screen.queryByText("Quality success")).toBeNull();
    expect(screen.queryByText("p50")).toBeNull();
    expect(screen.queryByText("openai/gpt-oss-20b")).toBeNull();
  });

  it("shows a run summary computed from the completed results", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "Economy passengers may carry one bag up to 7 kg / 15 lb.",
          correlationId: "corr-1",
          sources: [
            {
              title: "Cabin Baggage Allowance",
              url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "Domestic Economy Classic checked baggage is 20 kg / 44 lb.",
          correlationId: "corr-2",
          sources: [
            {
              title: "Checked Baggage Allowance",
              url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/checked-baggage-allowance.html",
            },
          ],
        }),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText("Run summary")).toBeTruthy();
      expect(statValue("Total")).toBe("2");
    });

    expect(screen.queryByText("No evaluation run yet.")).toBeNull();
    expect(statValue("Total")).toBe("2");
    expect(statValue("Passed")).toBe("2");
    expect(statValue("Failed")).toBe("0");
    expect(statValue("Infrastructure")).toBe("0");
    expect(statValue("Quality success")).toBe("100%");
    expect(statValue("Dataset version")).toBe("test-1");
    expect(statValue("Model")).toBe("openai/gpt-oss-20b");

    const policy = screen.getByRole("row", { name: /Policy/ });
    const cells = within(policy).getAllByRole("cell");
    expect(cells[0]?.textContent).toBe("2");
    expect(cells[1]?.textContent).toBe("2");
    expect(cells[2]?.textContent).toBe("0");
    expect(cells[3]?.textContent).toBe("0");
    expect(cells[4]?.textContent).toBe("100%");
  });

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

    // The summary is labeled partial after cancellation.
    expect(screen.getByText("Partial run")).toBeTruthy();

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

  it("shows the live current test, one at a time, while a run is active", async () => {
    const resolvers: Array<(value: Response) => void> = [];

    fetchMock.mockImplementation((url: string) => {
      if (String(url).includes("/eval-dataset.json")) {
        return new Response(JSON.stringify(validDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Promise<Response>((resolve) => {
        resolvers.push(resolve);
      });
    });

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    // The panel renders the first case before its response arrives.
    await waitFor(() => {
      expect(screen.getByText("Running")).toBeTruthy();
    });
    expect(screen.getByText("Policy")).toBeTruthy();
    expect(screen.getByText("p1")).toBeTruthy();
    expect(screen.getByText("Case 1 of 2")).toBeTruthy();
    expect(
      screen.getByText(/What is the cabin baggage allowance\?/),
    ).toBeTruthy();

    // Resolve the first case; the panel advances to the second case.
    act(() => {
      resolvers[0]?.(
        chatResponse({
          ok: true,
          content: "Economy passengers may carry one cabin bag up to 7 kg.",
          correlationId: "corr-1",
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByText("Case 2 of 2")).toBeTruthy();
    });
    expect(
      screen.getByText(/What is the checked baggage allowance\?/),
    ).toBeTruthy();

    // Finish the run; the panel disappears and results remain.
    act(() => {
      resolvers[1]?.(
        chatResponse({
          ok: true,
          content: "Checked baggage allowance is 20 kg.",
          correlationId: "corr-2",
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByText("Running")).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Run evaluation" })).toBeTruthy();
  });

  it("sends prior turns and assistant metadata for conversation cases", async () => {
    const conversationDataset = {
      version: "test-conversation",
      cases: [
        {
          id: "c1",
          category: "conversation",
          expectedIntent: "flight_search",
          turns: [
            {
              id: "c1-1",
              role: "user",
              content: "Find flights from Delhi to Mumbai tomorrow",
              createdAt: "2026-12-12T10:00:00.000Z",
            },
            {
              id: "c1-2",
              role: "assistant",
              content: "Here are sample flights from Delhi to Mumbai.",
              createdAt: "2026-12-12T10:00:05.000Z",
              metadata: {
                flightResults: [
                  {
                    id: "ai203-del-bom@2026-12-13",
                    flightNumber: "AI203",
                    origin: "DEL",
                    destination: "BOM",
                    departureTime: "2026-12-13T09:30:00+05:30",
                    arrivalTime: "2026-12-13T11:50:00+05:30",
                    duration: "PT2H20M",
                    status: "scheduled",
                    priceLabel: "INR 7,200",
                    isMockData: true,
                  },
                ],
              },
            },
            {
              id: "c1-3",
              role: "user",
              content: "the 9:30 flight",
              createdAt: "2026-12-12T10:00:30.000Z",
            },
          ],
          forbiddenClaims: ["live inventory"],
        },
      ],
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(conversationDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        chatResponse({
          ok: true,
          content: "AI203 departs at 09:30.",
          correlationId: "corr-c1",
        }),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/corr-c1/)).toBeTruthy();
    });

    const chatCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/api/chat"),
    );
    expect(chatCall).toBeTruthy();

    const body = JSON.parse(String(chatCall?.[1]?.body)) as {
      messages: Array<{
        id: string;
        role: string;
        metadata?: { flightResults?: Array<{ flightNumber: string }> };
      }>;
      currentMessage: { id: string; role: string; content: string };
    };

    // Prior user + assistant turns travel with the request, including the
    // structured flight metadata needed to resolve the follow-up.
    expect(body.messages).toHaveLength(2);
    expect(body.messages[1]?.id).toBe("c1-2");
    expect(body.messages[1]?.metadata?.flightResults?.[0]?.flightNumber).toBe(
      "AI203",
    );
    expect(body.currentMessage).toMatchObject({
      id: "c1-3",
      role: "user",
      content: "the 9:30 flight",
    });
  });

  it("scores flight cases using flightResults returned by the API", async () => {
    const flightDataset = {
      version: "test-flights",
      cases: [
        {
          id: "f1",
          category: "flight_search",
          expectedIntent: "flight_search",
          turns: [
            {
              id: "f1-1",
              role: "user",
              content: "Find flights from Delhi to Mumbai tomorrow",
              createdAt: "2026-12-12T10:00:00.000Z",
            },
          ],
          expectedFlightNumbers: ["AI101"],
          forbiddenClaims: ["live inventory"],
        },
      ],
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(flightDataset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            content: "Here is a sample flight from Delhi to Mumbai.",
            correlationId: "corr-f1",
            flightResults: [
              {
                id: "ai101-del-bom@2026-12-13",
                flightNumber: "AI101",
                origin: "DEL",
                destination: "BOM",
                departureTime: "2026-12-13T06:00:00+05:30",
                arrivalTime: "2026-12-13T08:15:00+05:30",
                duration: "PT2H15M",
                status: "scheduled",
                priceLabel: "INR 6,499",
                isMockData: true,
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    render(<EvalPage />);
    fireEvent.click(screen.getByRole("button", { name: "Run evaluation" }));

    await waitFor(() => {
      expect(screen.getByText(/PASS/)).toBeTruthy();
    });
    expect(screen.queryByText(/FAIL/)).toBeNull();
  });
});
