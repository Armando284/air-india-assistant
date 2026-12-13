// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatShell } from "./chat-shell";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ChatShell", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  beforeEach(() => {
    cleanup();
  });

  it("shows welcome state and suggested prompts", () => {
    render(<ChatShell sendMessage={async () => ({ ok: false, kind: "provider_unavailable" })} />);
    expect(screen.getByText("How can I help you today?")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "What is the cabin baggage allowance?" }),
    ).toBeTruthy();
  });

  it("places a suggested prompt into the composer", () => {
    render(<ChatShell sendMessage={async () => ({ ok: false, kind: "provider_unavailable" })} />);
    const [suggestion] = screen.getAllByRole("button", {
      name: "Find flights from Delhi to Mumbai tomorrow.",
    });
    fireEvent.click(suggestion);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    expect(textarea.value).toBe("Find flights from Delhi to Mumbai tomorrow.");
  });

  it("renders submitted user message immediately and renders assistant text safely", async () => {
    vi.useFakeTimers();
    let resolveResponse: ((value: { ok: true; content: string }) => void) | undefined;
    const sendMessage = vi.fn(
      () =>
        new Promise<{ ok: true; content: string }>((resolve) => {
          resolveResponse = resolve;
        }),
    );
    render(<ChatShell sendMessage={sendMessage} />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "<script>alert(1)</script>" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
    expect(document.querySelector("script")).toBeNull();
    expect(screen.getByText("Assistant is preparing a response...")).toBeTruthy();

    await act(async () => {
      resolveResponse?.({ ok: true, content: "Safe response" });
    });
    expect(screen.getByText("Safe response")).toBeTruthy();
  });

  it("renders assistant Markdown safely and keeps unsafe links inert", async () => {
    const content = [
      "**Cabin allowance**",
      "",
      "| Class | Weight |",
      "| --- | --- |",
      "| Economy | 7 kg |",
      "",
      "<script>alert(1)</script>",
      "",
      "[unsafe](javascript:alert(1)) [official](https://www.airindia.com/)",
    ].join("\n");
    render(
      <ChatShell sendMessage={async () => ({ ok: true, content })} />,
    );
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Baggage?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });

    const transcript = screen.getByRole("list", {
      name: "Conversation transcript",
    });
    expect(transcript.querySelector("strong")?.textContent).toBe(
      "Cabin allowance",
    );
    expect(transcript.textContent).not.toContain("**Cabin allowance**");
    expect(within(transcript).getByRole("table")).toBeTruthy();
    expect(
      transcript.querySelector("table")?.parentElement?.className,
    ).toContain("overflow-x-auto");
    expect(transcript.querySelector("script")).toBeNull();
    expect(transcript.querySelector('a[href^="javascript"]')).toBeNull();

    const official = within(transcript).getByRole("link", { name: "official" });
    expect(official.getAttribute("target")).toBe("_blank");
    expect(official.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("keeps user messages as plain text", async () => {
    render(
      <ChatShell
        sendMessage={async () => ({ ok: true, content: "ok" })}
      />,
    );
    const content = "**not bold** and <b>tag</b>";
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: content } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });

    const transcript = screen.getByRole("list", {
      name: "Conversation transcript",
    });
    expect(within(transcript).getByText(content)).toBeTruthy();
    expect(transcript.querySelector("strong")).toBeNull();
    expect(transcript.querySelector("b")).toBeNull();
  });

  it("submits on Enter and does not submit on Shift+Enter", async () => {
    vi.useFakeTimers();
    render(<ChatShell sendMessage={async () => ({ ok: true, content: "ok" })} />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "Line 1" } });
    const lineBreakEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    textarea.dispatchEvent(lineBreakEvent);
    expect(lineBreakEvent.defaultPrevented).toBe(false);
    expect(screen.queryByRole("list", { name: "Conversation transcript" })).toBeNull();
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Line 1");

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(screen.getByRole("list", { name: "Conversation transcript" })).toBeTruthy();
    expect(screen.getByText("Line 1")).toBeTruthy();
    await act(async () => {
      await Promise.resolve();
    });
  });

  it("prevents duplicate submit while request is pending", async () => {
    vi.useFakeTimers();
    let resolveResponse: ((value: { ok: true; content: string }) => void) | undefined;
    const sendMessage = vi.fn(
      () =>
        new Promise<{ ok: true; content: string }>((resolve) => {
          resolveResponse = resolve;
        }),
    );
    render(<ChatShell sendMessage={sendMessage} />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(screen.getAllByText("Hello")).toHaveLength(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: "Send message" }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      resolveResponse?.({ ok: true, content: "Done" });
    });
    expect((screen.getByRole("button", { name: "Send message" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("renders retrieved source links on the assistant message", async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      ok: true,
      content: "One cabin bag up to 7 kg in Economy.",
      sources: [
        {
          title: "Cabin Baggage Allowance",
          url: "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
        },
      ],
    });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "What is the cabin baggage allowance?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await act(async () => {
      await Promise.resolve();
    });

    const link = screen.getByRole("link", { name: "Cabin Baggage Allowance" });
    expect(link.getAttribute("href")).toBe(
      "https://www.airindia.com/in/en/travel-information/baggage-guidelines/cabin-baggage.html",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText("Sources")).toBeTruthy();
  });

  it("shows a truncation notice when the assistant response was shortened", async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      ok: true,
      content: "Cabin baggage allowance is one piece.",
      truncated: true,
    });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "What is the cabin baggage allowance?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/shortened due to length limits/i)).toBeTruthy();
    expect(screen.getByText(/Ask a follow-up for more details\./i)).toBeTruthy();
  });

  it("renders sample flight results with the mock-data label", async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      ok: true,
      content: "Sample flights from Delhi to Mumbai",
      flightResults: [
        {
          id: "ai101-del-bom@2026-12-12",
          flightNumber: "AI101",
          origin: "DEL",
          destination: "BOM",
          departureTime: "2026-12-12T06:00:00+05:30",
          arrivalTime: "2026-12-12T08:15:00+05:30",
          duration: "PT2H15M",
          status: "scheduled",
          priceLabel: "INR 6,499",
          isMockData: true,
        },
      ],
    });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Find flights from Delhi to Mumbai tomorrow" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/Sample data only/i)).toBeTruthy();
    expect(screen.getByText(/AI101 · DEL → BOM · 06:00 · INR 6,499/)).toBeTruthy();
  });

  it("forwards the prior transcript including structured flight results", async () => {
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        content: "Sample flights",
        flightResults: [
          {
            id: "ai101-del-bom@2026-12-12",
            flightNumber: "AI101",
            origin: "DEL",
            destination: "BOM",
            departureTime: "2026-12-12T06:00:00+05:30",
            arrivalTime: "2026-12-12T08:15:00+05:30",
            duration: "PT2H15M",
            status: "scheduled",
            isMockData: true,
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, content: "AI101 details" });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Find flights from Delhi to Mumbai tomorrow" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "What about the 6:00 flight?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });

    const secondRequest = sendMessage.mock.calls[1]?.[0] as {
      messages: Array<{
        role: string;
        content: string;
        metadata?: { flightResults?: Array<{ flightNumber: string }> };
      }>;
      currentMessage: { content: string };
    };
    expect(secondRequest.currentMessage.content).toBe("What about the 6:00 flight?");
    expect(secondRequest.messages).toHaveLength(2);
    expect(secondRequest.messages[1]?.metadata?.flightResults?.[0]?.flightNumber).toBe(
      "AI101",
    );
  });

  it("shows provider-unavailable state and retries the same message", async () => {
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: "provider_unavailable" })
      .mockResolvedValueOnce({ ok: true, content: "Recovered response" });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Need help" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Need help")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/temporarily unavailable/i);
    expect(sendMessage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => {
      await Promise.resolve();
    });

    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Recovered response")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("preserves transcript and shows retry on generic failure", async () => {
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, kind: "error" })
      .mockResolvedValueOnce({ ok: true, content: "Recovered after error" });

    render(<ChatShell sendMessage={sendMessage} />);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Check status" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Check status")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/something went wrong/i);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Recovered after error")).toBeTruthy();
  });
});

  it("requires confirmation before clearing and clears transcript/context state", async () => {
    const sendMessage = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, content: "First answer" })
      .mockResolvedValueOnce({ ok: true, content: "Second answer" });

    render(<ChatShell sendMessage={sendMessage} />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "First question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("First question")).toBeTruthy();
    expect(screen.getByText("First answer")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start new conversation" }));
    expect(screen.getByText(/clear this conversation/i)).toBeTruthy();
    expect(screen.getByText("First question")).toBeTruthy(); // not cleared yet

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/clear this conversation/i)).toBeNull();
    expect(screen.getByText("First question")).toBeTruthy(); // transcript restored

    fireEvent.click(screen.getByRole("button", { name: "Start new conversation" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear conversation" }));
    expect(screen.queryByText("First question")).toBeNull();
    expect(screen.queryByText("First answer")).toBeNull();
    expect(screen.getByText("How can I help you today?")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Second question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await act(async () => {
      await Promise.resolve();
    });

    expect(sendMessage).toHaveBeenCalledTimes(2);
    const secondCallArg = sendMessage.mock.calls[1]?.[0] as
      | { currentMessage: { content: string } }
      | undefined;
    expect(secondCallArg?.currentMessage.content).toBe("Second question");
    expect(screen.queryByText("First question")).toBeNull();
    expect(screen.getByText("Second answer")).toBeTruthy();
  });

  it("all controls have accessible names and visible focus indicators", () => {
    render(<ChatShell sendMessage={async () => ({ ok: false, kind: "provider_unavailable" })} />);

    // Composer has accessible label
    screen.getByLabelText("Message");

    // Send control has accessible name
    screen.getAllByRole("button", { name: "Send message" });

    // New-chat control has accessible name
    screen.getAllByRole("button", { name: "Start new conversation" });

    // Suggested prompts have accessible names (visible text)
    expect(screen.getAllByRole("button", { name: "What is the cabin baggage allowance?" })).toHaveLength(1);

    // All buttons have focus-visible outline classes
    const buttons = screen.getAllByRole("button");
    buttons.forEach((button) => {
      expect(button.className).toContain("focus-visible:outline");
      expect(button.className).toContain("focus-visible:outline-2");
    });
  });

  it("respects reduced-motion preference by removing hover transitions", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(<ChatShell sendMessage={async () => ({ ok: false, kind: "provider_unavailable" })} />);

    const suggestion = screen.getAllByRole("button", {
      name: "What is the cabin baggage allowance?",
    })[0];
    expect(suggestion.className).toContain("reduce-motion:hover:bg-transparent");

    const newChat = screen.getAllByRole("button", { name: "Start new conversation" })[0];
    expect(newChat.className).toContain("reduce-motion:hover:bg-transparent");
  });
