// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatConnector } from "./chat-connector";

type FetchCall = { url: string; body: unknown };

const fetchCalls: FetchCall[] = [];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const flightResult = {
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
};

beforeEach(() => {
  fetchCalls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        currentMessage?: { content?: string };
      };
      fetchCalls.push({ url: String(url), body });
      if ((body.currentMessage?.content ?? "").includes("6:00")) {
        return jsonResponse({
          ok: true,
          content: "AI101 departs at 06:00",
          correlationId: "corr-2",
          flightResults: [flightResult],
        });
      }
      return jsonResponse({
        ok: true,
        content: "Sample flights from Delhi to Mumbai",
        correlationId: "corr-1",
        flightResults: [flightResult],
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function send(text: string): Promise<void> {
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("ChatConnector structured state flow", () => {
  it("sends transcript with flight metadata so the follow-up keeps state", async () => {
    render(<ChatConnector />);

    await send("Find flights from Delhi to Mumbai tomorrow");
    expect(screen.getByText(/AI101 · DEL → BOM · 06:00 · INR 6,499/)).toBeTruthy();
    expect(screen.getByText(/Sample data only/i)).toBeTruthy();

    await send("What about the 6:00 flight?");

    expect(fetchCalls).toHaveLength(2);
    const secondBody = fetchCalls[1]?.body as {
      messages: Array<{
        role: string;
        metadata?: { flightResults?: Array<{ flightNumber: string }> };
      }>;
      currentMessage: { content: string };
    };
    expect(secondBody.currentMessage.content).toBe("What about the 6:00 flight?");
    const assistantWithFlights = secondBody.messages.find(
      (message) => message.role === "assistant",
    );
    expect(
      assistantWithFlights?.metadata?.flightResults?.[0]?.flightNumber,
    ).toBe("AI101");
  });
});
