/**
 * Background Studio workspace behaviour in jsdom: honest source validation
 * and the WebGL-unavailable fallback (jsdom has no WebGL — exactly the path
 * a browser without GPU support must take: no fake preview, clear note).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ChromaKeyStudio } from "../components/ChromaKeyStudio";

const origCreate = URL.createObjectURL;
const origRevoke = URL.revokeObjectURL;

afterEach(() => {
  URL.createObjectURL = origCreate;
  URL.revokeObjectURL = origRevoke;
  vi.unstubAllGlobals();
});

function stubBlobUrls() {
  URL.createObjectURL = vi.fn(() => "blob:chroma-test");
  URL.revokeObjectURL = vi.fn();
}

function pickFile(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe("ChromaKeyStudio", () => {
  it("asks for a green-screen source first", () => {
    render(<ChromaKeyStudio />);
    expect(screen.getByText(/green-screen video or image/i)).toBeInTheDocument();
  });

  it("rejects non-media files with an honest error", () => {
    stubBlobUrls();
    const { container } = render(<ChromaKeyStudio />);
    pickFile(container, new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(screen.getByText(/is not a video or image file/)).toBeInTheDocument();
    // stays on the dropzone — no fake preview
    expect(screen.getByText(/green-screen video or image/i)).toBeInTheDocument();
  });

  it("shows the controls and an honest fallback when WebGL is missing", async () => {
    stubBlobUrls();
    const { container } = render(<ChromaKeyStudio />);
    pickFile(container, new File(["x"], "take-01.png", { type: "image/png" }));

    // jsdom has no WebGL → capability report, not a fake preview
    expect(await screen.findByText(/WebGL is unavailable in this browser/)).toBeInTheDocument();

    // real controls are present and usable
    expect(screen.getByLabelText("Key colour")).toBeInTheDocument();
    expect(screen.getByLabelText("Similarity")).toBeInTheDocument();
    expect(screen.getByLabelText("Edge softness")).toBeInTheDocument();
    expect(screen.getByLabelText("Spill suppression")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pick from frame/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save frame PNG/ })).toBeInTheDocument();
    expect(container.querySelector(".chroma-stage")).not.toBeNull();

    // honest limitation notes are visible
    expect(screen.getByText(/not an AI matting model/)).toBeInTheDocument();
  });

  it("offers background modes with the transparent-video warning path", async () => {
    stubBlobUrls();
    const { container } = render(<ChromaKeyStudio />);
    pickFile(container, new File(["x"], "take-01.mp4", { type: "video/mp4" }));
    expect(await screen.findByText(/WebGL is unavailable in this browser/)).toBeInTheDocument();
    // solid / transparent / image options exist
    expect(screen.getByRole("button", { name: "Transparent" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Solid" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Image" })).toBeInTheDocument();

    // transparent + video → the honest alpha-flattening warning
    fireEvent.click(screen.getByRole("button", { name: "Transparent" }));
    expect(await screen.findByText(/flatten alpha to black/)).toBeInTheDocument();
    expect(container).toBeTruthy();
  });
});
