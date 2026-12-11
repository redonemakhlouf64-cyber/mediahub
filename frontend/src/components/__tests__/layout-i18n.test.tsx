/**
 * Shell RTL integration: the language switcher must flip navigation labels
 * and the document direction, and restore cleanly.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { Layout } from "../Layout";
import { getLang, setLang } from "../../i18n";

afterEach(() => {
  cleanup();
  setLang("en");
  localStorage.clear();
});

describe("Layout language switch", () => {
  it("renders English nav by default and switches the shell to Arabic RTL", () => {
    setLang("en");
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    );

    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.getByText("Video Editor")).toBeTruthy();

    fireEvent.click(screen.getByTestId("lang-switch"));

    expect(getLang()).toBe("ar");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByText("الرئيسية")).toBeTruthy();
    expect(screen.getByText("محرر الفيديو")).toBeTruthy();
    expect(screen.queryByText("Video Editor")).toBeNull();

    // Switching back restores LTR English.
    fireEvent.click(screen.getByTestId("lang-switch"));
    expect(getLang()).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByText("Video Editor")).toBeTruthy();
  });
});
