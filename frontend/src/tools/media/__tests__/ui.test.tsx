/**
 * Media tools UI smoke tests: the three workspace components mount, parse
 * real fixture bytes (PNG / EXIF JPEG), report errors honestly and expose
 * the strip-download path. Encoder/parser logic is covered by the pure
 * suites next door.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MetadataInspector } from "../metadata/MetadataInspector";
import { ExifViewer } from "../exif/ExifViewer";
import { GifVideoConverter } from "../gif/GifVideoConverter";
import { makeJpeg, makePng } from "./container-fixtures";

function fileFrom(bytes: Uint8Array, name: string, type: string): File {
  return new File([bytes.slice().buffer as ArrayBuffer], name, { type });
}

function hiddenFileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]');
  if (!input) throw new Error("file input not found");
  return input as HTMLInputElement;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("MetadataInspector", () => {
  it("mounts with an honest empty state", () => {
    render(<MetadataInspector />);
    expect(screen.getByTestId("metadata-inspector")).toBeInTheDocument();
    expect(screen.getByText("Inspect a media file")).toBeInTheDocument();
    expect(screen.getByText(/nothing is uploaded/)).toBeInTheDocument();
  });

  it("parses a real PNG fixture into format rows", async () => {
    const { container } = render(<MetadataInspector />);
    fireEvent.change(hiddenFileInput(container), {
      target: { files: [fileFrom(makePng(false), "shot.png", "image/png")] },
    });
    expect(await screen.findByText("PNG")).toBeInTheDocument();
    expect(screen.getByText("shot.png")).toBeInTheDocument();
    // rows are rendered in a table with real values
    expect(document.querySelector("table")).not.toBeNull();
    expect(screen.getByText("Inspect another")).toBeInTheDocument();
  });

  it("reports unsupported files instead of pretending", async () => {
    const { container } = render(<MetadataInspector />);
    fireEvent.change(hiddenFileInput(container), {
      target: { files: [fileFrom(new Uint8Array([1, 2, 3, 4]), "junk.bin", "application/octet-stream")] },
    });
    expect(await screen.findByText(/Unrecognised or unsupported container/)).toBeInTheDocument();
  });
});

describe("ExifViewer", () => {
  it("mounts with an honest empty state", () => {
    render(<ExifViewer />);
    expect(screen.getByTestId("exif-viewer")).toBeInTheDocument();
    expect(screen.getByText("Open an image to read its EXIF")).toBeInTheDocument();
  });

  it("reads EXIF from a fixture JPEG and shows camera make", async () => {
    const { container } = render(<ExifViewer />);
    fireEvent.change(hiddenFileInput(container), {
      target: { files: [fileFrom(makeJpeg({ app0: true, exif: true }), "photo.jpg", "image/jpeg")] },
    });
    expect(await screen.findByText("EXIF found")).toBeInTheDocument();
    expect(await screen.findByText("KaleidoCam")).toBeInTheDocument();
  });

  it("strips metadata through a real download", async () => {
    URL.createObjectURL = vi.fn(() => "blob:exif-test");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    const { container } = render(<ExifViewer />);
    fireEvent.change(hiddenFileInput(container), {
      target: { files: [fileFrom(makeJpeg({ app0: true, exif: true }), "photo.jpg", "image/jpeg")] },
    });
    await screen.findByText("KaleidoCam");
    fireEvent.click(screen.getByRole("button", { name: /Strip & download/ }));
    expect(await screen.findByText(/Removed 1 segment/)).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it("says so when a file has no EXIF", async () => {
    const { container } = render(<ExifViewer />);
    fireEvent.change(hiddenFileInput(container), {
      target: { files: [fileFrom(makePng(false), "plain.png", "image/png")] },
    });
    expect(await screen.findByText(/No EXIF block found/)).toBeInTheDocument();
  });
});

describe("GifVideoConverter", () => {
  it("mounts with both directions and an honest scope notice", () => {
    render(<GifVideoConverter />);
    expect(screen.getByTestId("gif-video-converter")).toBeInTheDocument();
    expect(screen.getByText("GIF → WebM")).toBeInTheDocument();
    expect(screen.getByText("Video → GIF")).toBeInTheDocument();
    expect(screen.getByText(/MP4 output requires the optional FFmpeg backend/)).toBeInTheDocument();
    expect(screen.getByText(/samples in real time/)).toBeInTheDocument();
  });

  it("rejects non-GIF input with the decoder's own message", async () => {
    const { container } = render(<GifVideoConverter />);
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [fileFrom(new Uint8Array([1, 2, 3]), "nope.gif", "image/gif")] },
    });
    expect(await screen.findByText(/Not a GIF file/)).toBeInTheDocument();
  });
});
