/**
 * GIF Maker — zero-prop wrapper around the shared images → frames → GIF
 * panel, wired to this tool's copy.
 */

import { FramesToGif } from "./FramesToGif";

export function GifMaker() {
  return (
    <FramesToGif
      title="GIF Maker"
      hint="Turn still images into an animated GIF with the in-house GIF89a encoder — sampling, palettes and looping are all real."
      dropTitle="Add images for your GIF"
      dropHint="PNG, JPEG or WebP — each file becomes one frame (scaled to 512px max by default)"
      limitation={
        <>
          Output is GIF only; MP4/WebM encoding needs the backend. For video sources use the GIF ⇄
          Video tool.
        </>
      }
    />
  );
}
