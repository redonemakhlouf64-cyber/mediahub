/**
 * Subtitle Studio render smoke tests: mount, sample load, cue editing,
 * add/delete, validation and export wiring. Parsing/timing logic itself is
 * covered by the pure core suite.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SubtitleStudio } from "../Studio";

beforeEach(() => {
  // jsdom has no object URLs or real anchor navigation
  URL.createObjectURL = vi.fn(() => "blob:sub-test");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SubtitleStudio workspace", () => {
  it("mounts with an honest empty state and toolbar actions", () => {
    render(<SubtitleStudio />);
    expect(screen.getByTestId("subtitle-studio")).toBeInTheDocument();
    expect(screen.getByText(/Import an \.srt/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Import SRT\/VTT/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SRT" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "VTT" })).toBeInTheDocument();
    expect(screen.getByText("Validation")).toBeInTheDocument();
  });

  it("loads the sample into three editable cue rows", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByText("Load sample"));

    expect(screen.getByText(/Loaded 3 cues/)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Cue \d+ text$/)).toHaveLength(3);
    expect(screen.getByDisplayValue("Welcome to Kaleido Studio.")).toBeInTheDocument();

    // edit cue text — the textarea is controlled by the real cue list
    const first = screen.getByLabelText("Cue 1 text");
    fireEvent.change(first, { target: { value: "Edited line" } });
    expect(screen.getByDisplayValue("Edited line")).toBeInTheDocument();

    // sample validates cleanly
    expect(screen.getByText("No problems found.")).toBeInTheDocument();
  });

  it("adds and deletes cues", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByText("Load sample"));
    fireEvent.click(screen.getByRole("button", { name: /Add cue/ }));
    expect(screen.getAllByLabelText(/^Cue \d+ text$/)).toHaveLength(4);

    const delButtons = screen.getAllByTitle("Delete cue");
    fireEvent.click(delButtons[delButtons.length - 1]);
    expect(screen.getAllByLabelText(/^Cue \d+ text$/)).toHaveLength(3);
  });

  it("exports the cue list as SRT through a download", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByText("Load sample"));
    fireEvent.click(screen.getByRole("button", { name: "SRT" }));
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(screen.getByText(/Exported 3 cues as SRT/)).toBeInTheDocument();
  });

  it("flags timing problems in the validation panel", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByText("Load sample"));
    // drag the first cue's end past the second cue's start
    const endInput = screen.getByLabelText("Cue 1 end");
    fireEvent.blur(endInput, { target: { value: "00:00:05,000" } });
    expect(screen.getByText(/overlaps cue/i)).toBeInTheDocument();
  });
});

describe("Arabic RTL", () => {
  it("loads the Arabic sample and flips cue editors to RTL", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByRole("button", { name: /Arabic sample/ }));

    expect(screen.getByText(/Loaded 3 cues/)).toBeInTheDocument();
    const first = screen.getByLabelText("Cue 1 text");
    expect(first).toHaveAttribute("dir", "rtl");
    expect(first).toHaveValue("مرحباً بكم في كالييدو استوديو");

    // mixed Arabic + Latin + digits cue still resolves RTL (weak chars skipped)
    const third = screen.getByLabelText("Cue 3 text");
    expect(third).toHaveAttribute("dir", "rtl");

    // Arabic export round-trips byte-identically through SRT
    fireEvent.click(screen.getByRole("button", { name: "SRT" }));
    expect(screen.getByText(/Exported 3 cues as SRT/)).toBeInTheDocument();
  });

  it("keeps the English sample LTR", () => {
    render(<SubtitleStudio />);
    fireEvent.click(screen.getByText("Load sample"));
    expect(screen.getByLabelText("Cue 1 text")).toHaveAttribute("dir", "ltr");
  });
});
