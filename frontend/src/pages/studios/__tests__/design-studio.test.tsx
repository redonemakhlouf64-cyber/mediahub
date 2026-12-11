/**
 * Design Studio gallery: recipe cards render (with honest labels even when
 * jsdom cannot draw), and clicking one really configures the Thumbnail
 * Maker below — size, layout, copy and palette come from RECIPES.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DesignStudio } from "../DesignStudio";
import { RECIPES } from "../../../tools/image/thumbnail/templates";

/** The Thumbnail Maker card inside the aggregated studio. */
function thumbSection() {
  return screen.getByText("Thumbnail maker").closest("section")!;
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:design-test");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DesignStudio template gallery", () => {
  it("renders one card per recipe with size and layout labels", () => {
    render(
      <MemoryRouter>
        <DesignStudio />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Template gallery/)).toBeInTheDocument();
    const cards = document.querySelectorAll(".design-recipe");
    expect(cards).toHaveLength(RECIPES.length);

    // every export size appears somewhere in the gallery
    for (const label of ["1280 × 720", "1920 × 1080", "1080 × 1080", "1080 × 1920"]) {
      expect(screen.getAllByText(new RegExp(label)).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("button", { name: /YouTube thumbnail/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Story cover/ })).toBeInTheDocument();
  });

  it("applies a clicked recipe to the Thumbnail Maker below", () => {
    render(
      <MemoryRouter>
        <DesignStudio />
      </MemoryRouter>,
    );
    const card = screen.getByRole("button", { name: /Instagram post/ });
    fireEvent.click(card);

    // card becomes the active selection
    expect(card).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/applied — the Thumbnail Maker is preconfigured/)).toBeInTheDocument();

    // the real Thumbnail Maker received size + copy + palette
    const tm = within(thumbSection());
    expect(tm.getByDisplayValue("Square Post")).toBeInTheDocument();
    expect(tm.getByDisplayValue("@kaleido")).toBeInTheDocument();
    // size select now shows the recipe's target size
    expect(tm.getByLabelText("Export size")).toHaveValue("1080x1080");
  });

  it("switches selection when another recipe is clicked", () => {
    render(
      <MemoryRouter>
        <DesignStudio />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Story cover/ }));
    fireEvent.click(screen.getByRole("button", { name: /Full HD opener/ }));

    expect(screen.getByRole("button", { name: /Full HD opener/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Story cover/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const tm = within(thumbSection());
    expect(tm.getByDisplayValue("Welcome")).toBeInTheDocument();
    expect(tm.getByLabelText("Export size")).toHaveValue("1920x1080");
  });

  it("still mounts the four design tools honestly", () => {
    render(
      <MemoryRouter>
        <DesignStudio />
      </MemoryRouter>,
    );
    expect(screen.getByText("Typography studio")).toBeInTheDocument();
    expect(screen.getByText("Thumbnail maker")).toBeInTheDocument();
    expect(screen.getByText("Sticker maker")).toBeInTheDocument();
    expect(screen.getByText("Color palette")).toBeInTheDocument();
    // layered designer absence is stated, not hidden
    expect(screen.getByText(/Layered canvas designer/)).toBeInTheDocument();
  });
});
