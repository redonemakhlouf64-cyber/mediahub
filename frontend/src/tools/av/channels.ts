/**
 * Channel layout mapping: mono ↔ stereo ↔ 5.1 downmix/upmix.
 *
 * Matrices are documented per direction so results are predictable and
 * unit-testable with synthetic arrays. Input channel count must match the
 * declared source layout.
 */

export type ChannelLayout = "mono" | "stereo" | "5.1";

export const LAYOUT_CHANNELS: Record<ChannelLayout, number> = {
  mono: 1,
  stereo: 2,
  "5.1": 6,
};

/** 5.1 channel order: [FL, FR, C, LFE, SL, SR]. */
const SURROUND_GAIN = Math.SQRT1_2; // ≈ 0.7071 — centre/surrounds at −3 dB

export function channelCount(layout: ChannelLayout): number {
  return LAYOUT_CHANNELS[layout];
}

export function layoutForChannelCount(count: number): ChannelLayout | null {
  if (count === 1) return "mono";
  if (count === 2) return "stereo";
  if (count === 6) return "5.1";
  return null;
}

/**
 * Remix channels between the supported layouts.
 * Throws when the input length does not match the declared source layout,
 * instead of silently producing garbage.
 */
export function remix(channels: Float32Array[], from: ChannelLayout, to: ChannelLayout): Float32Array[] {
  const expected = LAYOUT_CHANNELS[from];
  if (channels.length !== expected) {
    throw new Error(`remix: expected ${expected} channel(s) for “${from}”, got ${channels.length}.`);
  }
  if (from === to) return channels.map((c) => c.slice());

  const frames = channels[0].length;
  const make = (): Float32Array => new Float32Array(frames);

  if (from === "mono" && to === "stereo") {
    return [channels[0].slice(), channels[0].slice()];
  }
  if (from === "stereo" && to === "mono") {
    const out = make();
    const [l, r] = channels;
    for (let i = 0; i < frames; i++) out[i] = (l[i] + r[i]) / 2;
    return [out];
  }
  if (from === "mono" && to === "5.1") {
    // Mono goes to the front pair at full gain; centre/surrounds stay silent.
    return [channels[0].slice(), channels[0].slice(), make(), make(), make(), make()];
  }
  if (from === "stereo" && to === "5.1") {
    const [l, r] = channels;
    return [l.slice(), r.slice(), make(), make(), make(), make()];
  }
  if (from === "5.1" && to === "stereo") {
    const [fl, fr, c, , sl, sr] = channels;
    const outL = make();
    const outR = make();
    for (let i = 0; i < frames; i++) {
      outL[i] = fl[i] + SURROUND_GAIN * (c[i] + sl[i]);
      outR[i] = fr[i] + SURROUND_GAIN * (c[i] + sr[i]);
    }
    return [outL, outR];
  }
  if (from === "5.1" && to === "mono") {
    const [fl, fr, c, , sl, sr] = channels;
    const out = make();
    for (let i = 0; i < frames; i++) {
      out[i] = (fl[i] + fr[i]) / 2 + SURROUND_GAIN * (c[i] + sl[i] + sr[i]) / 2;
    }
    return [out];
  }
  throw new Error(`remix: unsupported route “${from}” → “${to}”.`);
}
