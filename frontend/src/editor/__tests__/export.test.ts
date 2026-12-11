/**
 * Export container selection is capability-probed via MediaRecorder.isTypeSupported
 * — never assumed. jsdom ships no MediaRecorder, which doubles as the honest
 * "unsupported browser" path.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { supportsMp4Export } from "../exportProject";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("supportsMp4Export", () => {
  it("returns false when MediaRecorder is unavailable", () => {
    vi.stubGlobal("MediaRecorder", undefined);
    expect(supportsMp4Export()).toBe(false);
  });

  it("returns true only when an MP4 mime is actually supported", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (m: string) => m.startsWith("video/mp4"),
    });
    expect(supportsMp4Export()).toBe(true);
  });

  it("stays false for WebM-only browsers", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: (m: string) => m.startsWith("video/webm"),
    });
    expect(supportsMp4Export()).toBe(false);
  });

  it("survives a throwing isTypeSupported without lying", () => {
    vi.stubGlobal("MediaRecorder", {
      isTypeSupported: () => {
        throw new Error("boom");
      },
    });
    expect(supportsMp4Export()).toBe(false);
  });
});
