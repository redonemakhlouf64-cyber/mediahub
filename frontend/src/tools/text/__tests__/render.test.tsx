/**
 * Render smoke tests: both workspaces must mount, show their real content
 * and respond to input. Canvas drawing itself is not exercised (jsdom has
 * no canvas) — the pure logic behind it is covered by the other suites.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextStudio } from "../TextStudio";
import { AiWrite } from "../AiWrite";

beforeEach(() => {
  // The preview loop must not tick state updates outside of act() here.
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TextStudio workspace", () => {
  it("mounts with the preview, controls and the full preset library", () => {
    render(<TextStudio />);
    expect(screen.getByTestId("ts-preview").textContent).toBe("Kaleido Studio");
    expect(screen.getByTestId("ts-preset-count").textContent).toMatch(
      /^\d+ of \d+ original presets$/,
    );
    const total = Number(
      screen
        .getByTestId("ts-preset-count")
        .textContent?.split(" ")[2],
    );
    expect(total).toBeGreaterThanOrEqual(80);
    expect(screen.getAllByTestId("ts-preset-card")).toHaveLength(total);

    // core controls exist
    expect(screen.getByLabelText("Text content")).toBeInTheDocument();
    expect(screen.getByLabelText("Font family")).toBeInTheDocument();
    expect(screen.getByLabelText("Font weight")).toBeInTheDocument();
    expect(screen.getByLabelText("Animation preset")).toBeInTheDocument();
    expect(screen.getByLabelText("Animation timeline")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Export PNG \(current frame\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy CSS/ })).toBeInTheDocument();
  });

  it("filters the library through the search box", () => {
    render(<TextStudio />);
    const before = screen.getAllByTestId("ts-preset-card").length;
    const search = screen.getByLabelText("Search presets");
    fireEvent.change(search, { target: { value: "neon" } });
    const after = screen.getAllByTestId("ts-preset-card").length;
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
    expect(screen.getByTestId("ts-preset-count").textContent).toContain(
      `${after} of ${before}`,
    );
    fireEvent.change(search, { target: { value: "no-such-thing-xyz" } });
    expect(screen.getByText(/No preset matches/)).toBeInTheDocument();
  });

  it("filters by category chip", () => {
    render(<TextStudio />);
    fireEvent.click(screen.getByRole("button", { name: "Captions" }));
    const cards = screen.getAllByTestId("ts-preset-card");
    expect(cards.length).toBeGreaterThanOrEqual(6);
    expect(cards.length).toBeLessThan(
      Number(screen.getByTestId("ts-preset-count").textContent?.split(" ")[2]),
    );
  });

  it("selects a preset and shows it as pressed", () => {
    render(<TextStudio />);
    const cards = screen.getAllByTestId("ts-preset-card");
    fireEvent.click(cards[3]);
    expect(cards[3]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Animation timeline")).toBeInTheDocument();
  });

  it("edits the text content into the preview", () => {
    render(<TextStudio />);
    const textarea = screen.getByLabelText("Text content");
    fireEvent.change(textarea, { target: { value: "Hello Kaleido" } });
    expect(screen.getByTestId("ts-preview").textContent).toBe("Hello Kaleido");
  });

  it("scrubs the timeline through the range input", () => {
    render(<TextStudio />);
    const scrubber = screen.getByLabelText("Animation timeline");
    fireEvent.change(scrubber, { target: { value: "500" } });
    expect(scrubber).toHaveValue("500");
  });
});

describe("AiWrite workspace", () => {
  it("states plainly that it is a template-based offline composer", () => {
    render(<AiWrite />);
    expect(
      screen.getByText(
        "Template-based offline composer — connect a model backend for neural generation.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nothing generated yet/)).toBeInTheDocument();
  });

  it("exposes all required inputs with platform limits", () => {
    render(<AiWrite />);
    expect(screen.getByText("Topic / niche")).toBeInTheDocument();
    expect(screen.getByLabelText(/Platform/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tone/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Language/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Keywords/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Regenerate/ })).toBeInTheDocument();
    expect(screen.getByText(/YouTube: Video title ≤ 100/)).toBeInTheDocument();
  });

  it("generates titles, descriptions, hashtags, prompts and SEO with counters", () => {
    render(<AiWrite />);
    fireEvent.change(screen.getByLabelText("Topic / niche"), {
      target: { value: "sourdough baking" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(screen.getByText("Titles — Video title")).toBeInTheDocument();
    expect(screen.getByText("Descriptions")).toBeInTheDocument();
    // appears twice: the result card and the history kind chip
    expect(screen.getAllByText("Hashtags").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("SEO meta")).toBeInTheDocument();

    // YouTube title counters read n/100
    expect(screen.getAllByText(/^\d+\/100$/).length).toBeGreaterThan(0);

    // history picks up every generated variant (6 titles + 3 descriptions
    // + hashtags + 2 SEO fields)
    expect(screen.getByText(/12 variants generated this session/)).toBeInTheDocument();
  });

  it("regenerates and keeps both generations in session history", () => {
    render(<AiWrite />);
    fireEvent.change(screen.getByLabelText("Topic / niche"), {
      target: { value: "sourdough baking" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    expect(screen.getByText(/12 variants generated this session/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Regenerate/ }));
    expect(screen.getByText(/24 variants generated this session/)).toBeInTheDocument();
  });

  it("keeps the X platform counters at 280", () => {
    render(<AiWrite />);
    fireEvent.change(screen.getByLabelText(/Platform/), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Topic / niche"), {
      target: { value: "sourdough baking" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    expect(screen.getByText("Titles — Post")).toBeInTheDocument();
    expect(screen.getAllByText(/^\d+\/280$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/X: Post ≤ 280/)).toBeInTheDocument();
  });
});
