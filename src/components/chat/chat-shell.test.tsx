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
    render(<ChatShell />);
    expect(screen.getByText("How can I help you today?")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "What is the cabin baggage allowance?" }),
    ).toBeTruthy();
  });

  it("places a suggested prompt into the composer", () => {
    render(<ChatShell />);
    const [suggestion] = screen.getAllByRole("button", {
      name: "Find flights from Delhi to Mumbai tomorrow.",
    });
    fireEvent.click(suggestion);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    expect(textarea.value).toBe("Find flights from Delhi to Mumbai tomorrow.");
  });

  it("renders submitted user message immediately and renders assistant text safely", async () => {
    vi.useFakeTimers();
    render(<ChatShell />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "<script>alert(1)</script>" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByText("<script>alert(1)</script>")).toBeTruthy();
    expect(document.querySelector("script")).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(screen.getByText(/chat service is not connected yet/i)).toBeTruthy();
  });
});
