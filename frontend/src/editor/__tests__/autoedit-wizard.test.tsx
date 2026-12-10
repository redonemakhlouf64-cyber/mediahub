/**
 * "Generate My Video" wizard: full local pipeline against image assets
 * (jsdom-safe — no video seeking or audio decoding needed), plus the
 * honest guards: no-media disabled state, Escape to close.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AutoEditWizard } from "../autoedit/AutoEditWizard";
import { AUTO_EDIT_PRESETS } from "../autoedit/presets";
import type { AutoEditResult } from "../autoedit/sequence";
import { createProject } from "../model/defaults";
import type { MediaAsset } from "../model/types";

const IMG: MediaAsset = {
  id: "i1",
  name: "photo.png",
  kind: "image",
  mimeType: "image/png",
  duration: 0,
  width: 800,
  height: 600,
  size: 1,
  url: "blob:i1",
};

afterEach(cleanup);

describe("Generate My Video wizard", () => {
  it("shows all ten presets and refuses to run without media", () => {
    render(
      <AutoEditWizard
        assets={[]}
        current={createProject()}
        onAccept={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Generate My Video" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(AUTO_EDIT_PRESETS.length);
    expect(
      screen.getByText(/Import at least one video or image first/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue/ })).toBeDisabled();
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <AutoEditWizard assets={[]} current={createProject()} onAccept={vi.fn()} onClose={onClose} />,
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("runs analysis → proposal → regenerate → accept for real", async () => {
    const onAccept = vi.fn();
    render(
      <AutoEditWizard
        assets={[IMG]}
        current={createProject()}
        onAccept={onAccept}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(screen.getByText(/How it works/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Analyze & generate/ }));

    // Result step: real stats + honest notes + skipped steps.
    expect(
      await screen.findByText(/Analysis is classical signal processing/, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText(/speech-to-text runs on the optional backend/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Accept & add to timeline/ })).toBeInTheDocument();

    // Regenerate produces another valid proposal (new seed, cached analysis).
    fireEvent.click(screen.getByRole("button", { name: /Regenerate/ }));
    expect(
      await screen.findByRole("button", { name: /Accept & add to timeline/ }, { timeout: 5000 }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Accept & add to timeline/ }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    const result = onAccept.mock.calls[0][0] as AutoEditResult;
    expect(result.stats.clips).toBeGreaterThan(0);
    expect(result.project.tracks.some((t) => t.clips.length > 0)).toBe(true);
  });
});
