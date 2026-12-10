/**
 * Render smoke tests for the video editor workspace: the app must mount
 * with its real timeline/preview/inspector, create a text clip through the
 * MediaBin and reflect it in the timeline. jsdom has no layout or media
 * playback, so drag/trim/seek math is covered by the pure model suites.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { VideoEditorApp } from "../VideoEditorApp";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("VideoEditorApp workspace", () => {
  it("mounts with header, empty preview, media bin and project inspector", () => {
    render(<VideoEditorApp />);
    expect(screen.getByTestId("video-editor-app")).toBeInTheDocument();
    expect(screen.getByTestId("ed-preview")).toBeInTheDocument();
    expect(screen.getByTestId("ed-timeline")).toBeInTheDocument();
    expect(screen.getByTestId("ed-media-bin")).toBeInTheDocument();
    expect(screen.getByTestId("ed-inspector")).toBeInTheDocument();
    // empty-state copy is honest about what to do next
    expect(screen.getByText("Empty timeline")).toBeInTheDocument();
    expect(screen.getByText(/No media yet/)).toBeInTheDocument();
    // project settings visible while nothing is selected
    expect(screen.getByLabelText("Project name")).toBeInTheDocument();
    expect(screen.getByText("Canvas")).toBeInTheDocument();
    // play is disabled with an empty timeline (no fake affordances)
    expect(screen.getByTestId("ed-play")).toBeDisabled();
  });

  it("creates a text clip at the playhead and selects it", () => {
    render(<VideoEditorApp />);
    fireEvent.click(screen.getByText("Text clip"));

    // a clip appears on the timeline with the default text
    const clips = screen.getAllByTestId(/^ed-clip-/);
    expect(clips).toHaveLength(1);

    // inspector switches from project settings to clip properties
    expect(screen.getByTestId("ed-inspector").textContent).toContain("Content");
    expect(screen.getByDisplayValue("Your text here")).toBeInTheDocument();

    // the stage now composites a text layer (preview is live, not an image)
    expect(screen.getByTestId("ed-text-layer").textContent).toContain("Your text here");
  });

  it("undo removes the clip that was just added", () => {
    render(<VideoEditorApp />);
    fireEvent.click(screen.getByText("Text clip"));
    expect(screen.getAllByTestId(/^ed-clip-/)).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /Undo/ }));
    expect(screen.queryAllByTestId(/^ed-clip-/)).toHaveLength(0);
  });

  it("splits the selected clip at the playhead with S", () => {
    render(<VideoEditorApp />);
    fireEvent.click(screen.getByText("Text clip"));
    // default text clip: start 0, duration 4s, playhead at 0 → nothing to split yet,
    // step the playhead forward first (ArrowRight = one frame at 30fps)
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "s" });
    // split inside the clip → two halves
    expect(screen.getAllByTestId(/^ed-clip-/)).toHaveLength(2);
  });
});
