import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { TOOL_UI_AV } from "../index";

/**
 * Contract + mount smoke tests: TOOL_UI_AV must map every AV tool id to a
 * component, and each workspace must render its file picker without
 * touching canvas/WebAudio (jsdom has neither — processing itself is
 * covered by the pure-module tests plus real-browser runs).
 */

const EXPECTED = [
  "audio-converter",
  "audio-compressor",
  "waveform-viewer",
  "contact-sheet",
  "scene-detector",
  "video-screenshots",
  "smart-renamer",
  "batch-processor",
  "background-studio",
];

describe("TOOL_UI_AV", () => {
  it("maps every AV tool id to a component", () => {
    expect(Object.keys(TOOL_UI_AV).sort()).toEqual([...EXPECTED].sort());
    for (const id of EXPECTED) {
      expect(typeof TOOL_UI_AV[id]).toBe("function");
    }
  });

  for (const id of EXPECTED) {
    it(`mounts the “${id}” workspace with its file picker`, () => {
      const Comp = TOOL_UI_AV[id];
      const { container, unmount } = render(<Comp />);
      expect(container.querySelector(".dropzone")).not.toBeNull();
      unmount();
    });
  }

  it("registers job runners for every queue-driven AV tool", async () => {
    const { hasRunner } = await import("../../../lib/jobs");
    for (const id of [
      "audio-converter",
      "audio-compressor",
      "contact-sheet",
      "scene-detector",
      "video-screenshots",
      "batch-processor",
    ]) {
      expect(hasRunner(id), `${id} runner`).toBe(true);
    }
    // Interactive tools run in-component and honestly have no queue runner.
    expect(hasRunner("waveform-viewer")).toBe(false);
    expect(hasRunner("smart-renamer")).toBe(false);
  });
});
