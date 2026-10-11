import { DateTime } from "luxon";
import type { TimeRange } from "./shift-conflicts";

/**
 * Where PB-05 gets each member's availability.
 *
 * STAND-IN until PB-02 (availability saved once, reused everywhere) stores it.
 * When it does, replace the body of getTeamAvailability with a call to
 * PB-02's function; nothing else in the schedule needs to change.
 *
 * Until then only the Scrum 1 demo team (supabase/seeds/pb05_demo_team.sql)
 * has availability, written as a weekly pattern in the team's time zone so it
 * lines up with whichever week is open. Everyone on any other team shows as
 * "no availability submitted".
 */

/** Member ID to their availability that week, or null if they haven't submitted any. */
export type TeamAvailability = Record<string, TimeRange[] | null>;

const DEMO_TEAM_ID = "a0000000-0000-4000-8000-000000000001";

/** Weekday (1 = Monday … 7 = Sunday) to local [from, to) hours. */
type WeeklyPattern = Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, [number, number][]>>;

const weekdays = (hours: [number, number][]): WeeklyPattern => ({
  1: hours, 2: hours, 3: hours, 4: hours, 5: hours,
});

const DEMO_PATTERNS: Record<string, WeeklyPattern | null> = {
  // Marcus Reed, manager: office hours.
  "b0000000-0000-4000-8000-000000000001": weekdays([[8, 18]]),
  // Maya Alvarez: weekday days, so day shifts are clear.
  "b0000000-0000-4000-8000-000000000002": weekdays([[9, 17]]),
  // Jordan Kim: mornings only, so an afternoon shift conflicts.
  "b0000000-0000-4000-8000-000000000003": {
    ...weekdays([[6, 12]]),
    6: [[6, 12]],
    7: [[6, 12]],
  },
  // Priya Shah: hasn't submitted availability yet.
  "b0000000-0000-4000-8000-000000000004": null,
  // Daniel Okafor: weekday evenings and weekend days, so 12–5 is a partial conflict.
  "b0000000-0000-4000-8000-000000000005": {
    ...weekdays([[16, 22]]),
    6: [[9, 17]],
    7: [[9, 17]],
  },
  // Riley Chen: Tuesday, Thursday and Saturday.
  "b0000000-0000-4000-8000-000000000006": { 2: [[10, 18]], 4: [[10, 18]], 6: [[10, 18]] },
};

function expand(pattern: WeeklyPattern, weekStart: DateTime): TimeRange[] {
  const ranges: TimeRange[] = [];
  // A day either side, so overnight shifts at the edges of the week are covered.
  for (let offset = -1; offset < 8; offset++) {
    const day = weekStart.plus({ days: offset });
    for (const [from, to] of pattern[day.weekday as keyof WeeklyPattern] ?? []) {
      ranges.push({
        start: day.set({ hour: from }).toJSDate(),
        end: day.set({ hour: to }).toJSDate(),
      });
    }
  }
  return ranges;
}

/**
 * Availability for every member of a team during the week starting at
 * `weekStart`, which should be a Monday at midnight in the team's time zone.
 */
export async function getTeamAvailability(
  teamId: string,
  memberIds: string[],
  weekStart: DateTime,
): Promise<TeamAvailability> {
  const availability: TeamAvailability = {};
  for (const id of memberIds) {
    const pattern = teamId === DEMO_TEAM_ID ? DEMO_PATTERNS[id] : undefined;
    availability[id] = pattern ? expand(pattern, weekStart) : null;
  }
  return availability;
}
