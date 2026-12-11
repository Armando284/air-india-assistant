// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatShell } from "./chat-shell";

describe("ChatShell", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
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

  it("submits on Enter and does not submit on Shift+Enter", async () => {
    vi.useFakeTimers();
    render(<ChatShell sendMessage={async () => ({ ok: true, content: "ok" })} />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "Line 1" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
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
    const secondCallArg = sendMessage.mock.calls[1]?.[0] as { content: string } | undefined;
    expect(secondCallArg?.content).toBe("Second question");
    expect(screen.queryByText("First question")).toBeNull();
    expect(screen.getByText("Second answer")).toBeTruthy();
  });
