import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  dashboardRows,
  dropIndex,
  moveCard,
  normalizeLayout,
  sameLayout,
  toggleCard,
  type LayoutEntry,
} from "../src/lib/dashboard/layout";

const ids = (layout: LayoutEntry[]) => layout.map((entry) => entry.id);

describe("normalizeLayout", () => {
  it("gives the default layout when nothing was saved", () => {
    expect(normalizeLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(normalizeLayout("junk")).toEqual(DEFAULT_LAYOUT);
  });

  it("keeps the saved order and visibility (PB-14 AC 3)", () => {
    const saved = [
      { id: "pending", visible: true },
      { id: "stats", visible: false },
      { id: "week", visible: true },
      { id: "todo", visible: true },
      { id: "calendar", visible: false },
      { id: "announcements", visible: true },
    ];
    expect(normalizeLayout(saved)).toEqual(saved);
  });

  it("drops unknown and repeated cards and adds missing ones at the end", () => {
    const layout = normalizeLayout([
      { id: "pending", visible: false },
      { id: "retired-card", visible: true },
      { id: "pending", visible: true },
      { id: "stats", visible: "yes" },
    ]);
    expect(layout[0]).toEqual({ id: "pending", visible: false });
    expect(ids(layout)).toEqual(["pending", "stats", "week", "todo", "calendar", "announcements"]);
    // Missing cards come back with their default visibility.
    expect(layout.find((entry) => entry.id === "announcements")?.visible).toBe(false);
    expect(layout.find((entry) => entry.id === "stats")?.visible).toBe(true);
  });
});

describe("editing a layout", () => {
  it("moves a card to a new position", () => {
    expect(ids(moveCard(DEFAULT_LAYOUT, 4, 0))).toEqual(["pending", "stats", "week", "todo", "calendar", "announcements"]);
    expect(ids(moveCard(DEFAULT_LAYOUT, 0, 1))).toEqual(["week", "stats", "todo", "calendar", "pending", "announcements"]);
  });

  it("ignores moves off either end", () => {
    expect(moveCard(DEFAULT_LAYOUT, 0, -1)).toEqual(DEFAULT_LAYOUT);
    expect(moveCard(DEFAULT_LAYOUT, 5, 6)).toEqual(DEFAULT_LAYOUT);
  });

  it("toggles one card without touching the others", () => {
    const layout = toggleCard(DEFAULT_LAYOUT, "todo");
    expect(layout.find((entry) => entry.id === "todo")?.visible).toBe(false);
    expect(layout.filter((entry) => entry.id !== "todo")).toEqual(DEFAULT_LAYOUT.filter((entry) => entry.id !== "todo"));
  });

  it("never changes the layout it was given, so Cancel can restore it (AC 4)", () => {
    const before = structuredClone(DEFAULT_LAYOUT);
    moveCard(DEFAULT_LAYOUT, 0, 3);
    toggleCard(DEFAULT_LAYOUT, "stats");
    expect(DEFAULT_LAYOUT).toEqual(before);
  });

  it("compares layouts by order and visibility", () => {
    expect(sameLayout(DEFAULT_LAYOUT, normalizeLayout(null))).toBe(true);
    expect(sameLayout(DEFAULT_LAYOUT, moveCard(DEFAULT_LAYOUT, 0, 1))).toBe(false);
    expect(sameLayout(DEFAULT_LAYOUT, toggleCard(DEFAULT_LAYOUT, "week"))).toBe(false);
  });
});

describe("dropIndex (dragging a row with a mouse or a finger)", () => {
  // Five 60px rows starting at y=100: middles at 130, 190, 250, 310, 370.
  const middles = [130, 190, 250, 310, 370];

  it("stays put until the pointer passes a neighbour's middle", () => {
    expect(dropIndex(150, middles, 0)).toBe(0);
    expect(dropIndex(185, middles, 0)).toBe(0);
    expect(dropIndex(250, middles, 2)).toBe(2);
  });

  it("moves down past each middle the pointer crosses", () => {
    expect(dropIndex(195, middles, 0)).toBe(1);
    expect(dropIndex(315, middles, 0)).toBe(3);
  });

  it("moves up the same way", () => {
    expect(dropIndex(245, middles, 4)).toBe(2);
    expect(dropIndex(125, middles, 4)).toBe(0);
  });

  it("clamps to the first and last place when dragged off the list", () => {
    expect(dropIndex(-500, middles, 3)).toBe(0);
    expect(dropIndex(5000, middles, 1)).toBe(4);
  });

  it("feeds moveCard to give the dragged order", () => {
    const to = dropIndex(315, middles, 0);
    expect(ids(moveCard(DEFAULT_LAYOUT, 0, to))).toEqual(["week", "todo", "calendar", "stats", "pending", "announcements"]);
  });
});

describe("dashboardRows", () => {
  it("lays out the default Dashboard as it was before PB-14", () => {
    expect(dashboardRows(DEFAULT_LAYOUT)).toEqual([
      { kind: "wide", id: "stats" },
      { kind: "wide", id: "week" },
      { kind: "grid", ids: ["todo", "calendar", "pending"] },
    ]);
  });

  it("leaves hidden cards out (AC 1)", () => {
    expect(dashboardRows(toggleCard(DEFAULT_LAYOUT, "calendar"))).toEqual([
      { kind: "wide", id: "stats" },
      { kind: "wide", id: "week" },
      { kind: "grid", ids: ["todo", "pending"] },
    ]);
  });

  it("follows the saved order, splitting grids around wide cards (AC 2)", () => {
    const layout = normalizeLayout([
      { id: "pending", visible: true },
      { id: "week", visible: true },
      { id: "announcements", visible: true },
      { id: "todo", visible: true },
      { id: "stats", visible: false },
    ]);
    expect(dashboardRows(layout)).toEqual([
      { kind: "grid", ids: ["pending"] },
      { kind: "wide", id: "week" },
      { kind: "grid", ids: ["announcements", "todo", "calendar"] },
    ]);
  });

  it("is empty when every card is hidden", () => {
    expect(dashboardRows(DEFAULT_LAYOUT.map((entry) => ({ ...entry, visible: false })))).toEqual([]);
  });
});
