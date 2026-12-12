/**
 * Downloader Center workflow: live detection, the honest failure path for
 * platform sources without a backend, and the browser-native local path
 * for direct media URLs. No network is available in jsdom — which is
 * exactly the offline situation these tests exercise.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { Downloader } from "../Downloader";
import { setLang } from "../../i18n";

afterEach(() => {
  cleanup();
  setLang("en");
});

function paste(url: string) {
  fireEvent.change(screen.getByLabelText(/media url/i), {
    target: { value: url },
  });
}

describe("Downloader workflow", () => {
  it("lists all 16 providers with truthful status pills", () => {
    render(
      <MemoryRouter>
        <Downloader />
      </MemoryRouter>,
    );
    expect(document.querySelectorAll(".dl-step")).toHaveLength(6);
    expect(document.querySelectorAll(".platform-card")).toHaveLength(16);
    expect(screen.getAllByText("YouTube").length).toBeGreaterThanOrEqual(1);
    // the vocabulary appears as pills, not a single misleading binary
    expect(screen.getAllByText("Backend required").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Available").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Unsupported").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Authentication required").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Limited support").length).toBeGreaterThan(0);
  });

  it("fails honestly for a platform URL when no backend is connected", async () => {
    render(
      <MemoryRouter>
        <Downloader />
      </MemoryRouter>,
    );
    paste("https://www.youtube.com/watch?v=abc");
    // live detection shows the source + its truthful status immediately
    expect(screen.getAllByText("YouTube").length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole("button", { name: /check availability/i }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Backend required");
    expect(alert.textContent).toContain("optional backend");
    // an official alternative and a path to connect the backend are offered
    expect(
      within(alert).getByRole("link", { name: /open the official service/i }),
    ).toBeTruthy();
    expect(
      within(alert).getByRole("link", { name: /open settings/i }),
    ).toBeTruthy();
    // no fake media, no fake formats
    expect(screen.queryByText("Available formats")).toBeNull();
  });

  it("explains authentication-required and unsupported sources without any backend", async () => {
    render(
      <MemoryRouter>
        <Downloader />
      </MemoryRouter>,
    );
    paste("https://www.linkedin.com/in/someone");
    fireEvent.click(screen.getByRole("button", { name: /check availability/i }));
    const authAlert = await screen.findByRole("alert");
    expect(authAlert.textContent).toContain("Authentication required");
    expect(authAlert.textContent).toContain("never bypasses authentication");

    paste("https://www.threads.net/@u/post/1");
    fireEvent.click(screen.getByRole("button", { name: /check availability/i }));
    const unsupportedAlert = await screen.findByRole("alert");
    expect(unsupportedAlert.textContent).toContain("Unsupported source");
    expect(unsupportedAlert.textContent).toContain("official app");
  });

  it("resolves a direct media URL locally and exposes the format choice", async () => {
    render(
      <MemoryRouter>
        <Downloader />
      </MemoryRouter>,
    );
    paste("https://cdn.example.com/media/clip.mp4");
    fireEvent.click(screen.getByRole("button", { name: /check availability/i }));

    expect(await screen.findByText("clip.mp4")).toBeTruthy();
    expect(screen.getByText("as-published")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /download selected/i }),
    ).toBeTruthy();
    expect(
      screen.getAllByText(/checked locally/i).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("rejects an unsupported URL with guidance instead of a dead end", async () => {
    render(
      <MemoryRouter>
        <Downloader />
      </MemoryRouter>,
    );
    paste("https://example.com/some-page");
    fireEvent.click(screen.getByRole("button", { name: /check availability/i }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("No provider claims this URL");
  });
});
