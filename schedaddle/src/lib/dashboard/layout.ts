/**
 * PB-14: which Dashboard cards a member sees, and in what order.
 *
 * The saved layout lives on team_members.dashboard_layout (migration 013) as
 * [{ id, visible }]. These helpers are pure so the page, the Customize dialog
 * and the save action all agree on what a valid layout is.
 */

export type CardId = "stats" | "week" | "todo" | "calendar" | "pending" | "announcements";

export type CardInfo = {
  id: CardId;
  /** Shown in Customize Dashboard (Figma "Customise Dashboard"). */
  title: string;
  description: string;
  /** Full-width cards take a whole row; the rest share a three-column grid. */
  wide: boolean;
  /** Visible before the member customizes anything. */
  visibleByDefault: boolean;
};

export type LayoutEntry = { id: CardId; visible: boolean };

/** In default order — the Dashboard as it looked before PB-14. */
export const CARDS: readonly CardInfo[] = [
  { id: "stats", title: "Quick stats", description: "Shifts, hours, replies waiting, swaps", wide: true, visibleByDefault: true },
  { id: "week", title: "This Week at a Glance", description: "Your shifts Monday to Sunday", wide: true, visibleByDefault: true },
  { id: "todo", title: "To Do", description: "Things needing your action", wide: false, visibleByDefault: true },
  { id: "calendar", title: "Calendar", description: "Month view with today marked", wide: false, visibleByDefault: true },
  { id: "pending", title: "Pending responses", description: "Waiting for your response, and theirs", wide: false, visibleByDefault: true },
  { id: "announcements", title: "Latest announcements", description: "The two most recent posts", wide: false, visibleByDefault: false },
];

const BY_ID = new Map(CARDS.map((card) => [card.id, card]));

export function cardInfo(id: CardId): CardInfo {
  return BY_ID.get(id)!;
}

export const DEFAULT_LAYOUT: readonly LayoutEntry[] = CARDS.map((card) => ({
  id: card.id,
  visible: card.visibleByDefault,
}));

/**
 * Turns whatever was saved (or sent) into a complete layout: unknown IDs and
 * repeats are dropped, and cards added since the layout was saved are put
 * at the end with their default visibility. null or junk → the default.
 */
export function normalizeLayout(saved: unknown): LayoutEntry[] {
  if (!Array.isArray(saved)) return DEFAULT_LAYOUT.map((entry) => ({ ...entry }));

  const seen = new Set<CardId>();
  const layout: LayoutEntry[] = [];

  for (const item of saved) {
    if (typeof item !== "object" || item === null) continue;
    const { id, visible } = item as Record<string, unknown>;
    if (typeof id !== "string" || !BY_ID.has(id as CardId) || seen.has(id as CardId)) continue;
    if (typeof visible !== "boolean") continue;
    seen.add(id as CardId);
    layout.push({ id: id as CardId, visible });
  }

  for (const entry of DEFAULT_LAYOUT) {
    if (!seen.has(entry.id)) layout.push({ ...entry });
  }

  return layout;
}

export function sameLayout(a: readonly LayoutEntry[], b: readonly LayoutEntry[]): boolean {
  return a.length === b.length && a.every((entry, i) => entry.id === b[i]!.id && entry.visible === b[i]!.visible);
}

/** Moves the card at `from` so it ends up at `to`. Out-of-range moves change nothing. */
export function moveCard(layout: readonly LayoutEntry[], from: number, to: number): LayoutEntry[] {
  const next = [...layout];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

/**
 * Where the row being dragged (currently at `from`) should go, given the
 * pointer's height and the vertical middle of every row: after each other
 * row whose middle the pointer has passed. Works for mouse and touch.
 */
export function dropIndex(pointerY: number, rowMiddles: readonly number[], from: number): number {
  return rowMiddles.filter((middle, i) => i !== from && middle < pointerY).length;
}

export function toggleCard(layout: readonly LayoutEntry[], id: CardId): LayoutEntry[] {
  return layout.map((entry) => (entry.id === id ? { ...entry, visible: !entry.visible } : entry));
}

export type DashboardRow = { kind: "wide"; id: CardId } | { kind: "grid"; ids: CardId[] };

/**
 * The visible cards as rows, in the member's order. A wide card is a row of
 * its own; runs of narrow cards next to each other share one grid.
 */
export function dashboardRows(layout: readonly LayoutEntry[]): DashboardRow[] {
  const rows: DashboardRow[] = [];
  for (const entry of layout) {
    if (!entry.visible) continue;
    if (cardInfo(entry.id).wide) {
      rows.push({ kind: "wide", id: entry.id });
      continue;
    }
    const last = rows.at(-1);
    if (last?.kind === "grid") last.ids.push(entry.id);
    else rows.push({ kind: "grid", ids: [entry.id] });
  }
  return rows;
}
