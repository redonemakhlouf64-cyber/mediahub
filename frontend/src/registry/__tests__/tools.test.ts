import { describe, it, expect } from "vitest";
import { TOOLS } from "../tools";
import { ICONS } from "../../components/iconMap";
import { STATUS_LABEL, isUsable } from "../../lib/status";

const VALID_STATUSES = new Set(Object.keys(STATUS_LABEL));

describe("tool registry integrity", () => {
  it("has at least 50 tools", () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(50);
  });

  it("has unique ids", () => {
    const ids = TOOLS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique routes", () => {
    const routes = TOOLS.map((t) => t.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("every tool has a known status", () => {
    for (const t of TOOLS) {
      expect(VALID_STATUSES.has(t.status), `${t.id}: ${t.status}`).toBe(true);
    }
  });

  it("every tool has a resolvable icon", () => {
    for (const t of TOOLS) {
      expect(ICONS[t.icon], `${t.id} → ${t.icon}`).toBeTruthy();
    }
  });

  it("every tool has a description and category", () => {
    for (const t of TOOLS) {
      expect(t.description.length, t.id).toBeGreaterThan(10);
      expect(t.category, t.id).toBeTruthy();
    }
  });

  it("status honesty: tools needing a backend are not marked IMPLEMENTED", () => {
    for (const t of TOOLS) {
      if (t.runtime === "backend") {
        expect(isUsable(t.status), t.id).toBe(false);
      }
    }
  });

  it("status honesty: browser tools marked IMPLEMENTED carry a status note or are self-evident", () => {
    const implemented = TOOLS.filter((t) => t.status === "IMPLEMENTED");
    expect(implemented.length).toBeGreaterThan(0);
    for (const t of implemented) {
      expect(t.runtime === "browser" || t.runtime === "hybrid", t.id).toBe(true);
    }
  });
});
