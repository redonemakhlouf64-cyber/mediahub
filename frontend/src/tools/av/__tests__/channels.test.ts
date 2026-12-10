import { describe, it, expect } from "vitest";
import { remix, channelCount, layoutForChannelCount } from "../channels";

const fill = (n: number, v: number) => new Float32Array(n).fill(v);

describe("channel layouts", () => {
  it("maps counts to layouts", () => {
    expect(channelCount("mono")).toBe(1);
    expect(channelCount("stereo")).toBe(2);
    expect(channelCount("5.1")).toBe(6);
    expect(layoutForChannelCount(1)).toBe("mono");
    expect(layoutForChannelCount(2)).toBe("stereo");
    expect(layoutForChannelCount(6)).toBe("5.1");
    expect(layoutForChannelCount(3)).toBeNull();
  });

  it("returns a copy for identity remaps", () => {
    const l = fill(8, 0.5);
    const r = fill(8, -0.5);
    const out = remix([l, r], "stereo", "stereo");
    expect(out).toHaveLength(2);
    expect(out[0]).not.toBe(l);
    expect(Array.from(out[1])).toEqual(Array.from(r));
  });

  it("downmixes stereo → mono as the average", () => {
    const l = new Float32Array([1, 1, -1]);
    const r = new Float32Array([0, -1, 1]);
    const [m] = remix([l, r], "stereo", "mono");
    expect(Array.from(m)).toEqual([0.5, 0, 0]);
  });

  it("upmixes mono → stereo by duplication", () => {
    const m = new Float32Array([0.5, -0.25]);
    const [l, r] = remix([m], "mono", "stereo");
    expect(Array.from(l)).toEqual([0.5, -0.25]);
    expect(Array.from(r)).toEqual([0.5, -0.25]);
  });

  it("routes mono/stereo into the front pair of 5.1", () => {
    const m = new Float32Array([0.5, 0.25]);
    const up = remix([m], "mono", "5.1");
    expect(up).toHaveLength(6);
    expect(Array.from(up[0])).toEqual([0.5, 0.25]);
    expect(Array.from(up[1])).toEqual([0.5, 0.25]);
    for (let c = 2; c < 6; c++) expect(Array.from(up[c])).toEqual([0, 0]);

    const st = remix([fill(4, 1), fill(4, -1)], "stereo", "5.1");
    expect(Array.from(st[0])).toEqual([1, 1, 1, 1]);
    expect(Array.from(st[1])).toEqual([-1, -1, -1, -1]);
    expect(Array.from(st[2])).toEqual([0, 0, 0, 0]);
  });

  it("downmixes 5.1 → stereo with −3 dB centre and surrounds", () => {
    const frames = 4;
    const fl = fill(frames, 1);
    const fr = fill(frames, -1);
    const c = fill(frames, 1);
    const lfe = fill(frames, 1);
    const sl = fill(frames, 0.5);
    const sr = fill(frames, -0.5);
    const [l, r] = remix([fl, fr, c, lfe, sl, sr], "5.1", "stereo");
    const g = Math.SQRT1_2;
    expect(l[0]).toBeCloseTo(1 + g * (1 + 0.5), 6);
    expect(r[0]).toBeCloseTo(-1 + g * (1 - 0.5), 6);
    // LFE is intentionally discarded in stereo downmix.
    expect(l[0]).toBeCloseTo(1 + g * 1 + g * 0.5, 6);
  });

  it("downmixes 5.1 → mono", () => {
    const frames = 2;
    const chans = [fill(frames, 1), fill(frames, 1), fill(frames, 1), fill(frames, 1), fill(frames, 1), fill(frames, 1)];
    const [m] = remix(chans, "5.1", "mono");
    const expected = 1 + Math.SQRT1_2 * 3 / 2;
    expect(m[0]).toBeCloseTo(expected, 6);
  });

  it("throws when the channel count does not match the layout", () => {
    expect(() => remix([fill(4, 0), fill(4, 0), fill(4, 0)], "stereo", "mono")).toThrow();
    expect(() => remix([fill(4, 0)], "5.1", "stereo")).toThrow();
  });
});
