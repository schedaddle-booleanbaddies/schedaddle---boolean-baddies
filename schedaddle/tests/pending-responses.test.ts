import { describe, expect, it } from "vitest";
import {
  limitRows,
  waitingOnOthersRows,
  waitingOnYouRows,
  waitingTime,
  type PendingData,
} from "../src/lib/polls/pending";

const now = new Date("2026-10-26T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("waitingTime (AC 3)", () => {
  it("says how long a response has been pending", () => {
    expect(waitingTime(ago(20 * 1000), now)).toBe("just now");
    expect(waitingTime(ago(1 * MIN), now)).toBe("1 minute ago");
    expect(waitingTime(ago(45 * MIN), now)).toBe("45 minutes ago");
    expect(waitingTime(ago(1 * HOUR), now)).toBe("1 hour ago");
    expect(waitingTime(ago(23 * HOUR), now)).toBe("23 hours ago");
    expect(waitingTime(ago(30 * HOUR), now)).toBe("yesterday");
    expect(waitingTime(ago(4 * DAY), now)).toBe("4 days ago");
    expect(waitingTime(ago(13 * DAY), now)).toBe("13 days ago");
    expect(waitingTime(ago(15 * DAY), now)).toBe("2 weeks ago");
  });

  it("treats a future or unreadable time as just now", () => {
    expect(waitingTime(new Date(now.getTime() + HOUR).toISOString(), now)).toBe("just now");
    expect(waitingTime("not a date", now)).toBe("just now");
  });
});

const data: PendingData = {
  waitingOnYou: [
    {
      eventId: "e1",
      title: "Team lunch, next week",
      sentAt: ago(2 * DAY),
      organizerName: "Marcus Reed",
      inviteToken: "invite-1",
    },
  ],
  waitingOnOthers: [
    {
      eventId: "e2",
      title: "Week of 2 November, Scrum 1",
      sentAt: ago(3 * DAY),
      organizerToken: "org-2",
      memberId: "m1",
      displayName: "Jordan Kim",
    },
    {
      eventId: "e2",
      title: "Week of 2 November, Scrum 1",
      sentAt: ago(3 * DAY),
      organizerToken: "org-2",
      memberId: "m2",
      displayName: "Priya Shah",
    },
  ],
};

describe("rows", () => {
  it("lists polls waiting on you by who sent them, linking to your answer page (AC 5)", () => {
    expect(waitingOnYouRows(data)).toEqual([
      { key: "e1", name: "Marcus", sentAt: data.waitingOnYou[0].sentAt, detail: "Team lunch, next week", href: "/poll/invite-1" },
    ]);
  });

  it("lists each person you're waiting on, linking to the poll's results (AC 1)", () => {
    const rows = waitingOnOthersRows(data);
    expect(rows.map((row) => row.name)).toEqual(["Jordan", "Priya"]);
    expect(rows[0].href).toBe("/availability/polls/e2/org-2");
    expect(new Set(rows.map((row) => row.key)).size).toBe(2);
  });

  it("falls back when the sender is unknown", () => {
    const rows = waitingOnYouRows({ ...data, waitingOnYou: [{ ...data.waitingOnYou[0], organizerName: null }] });
    expect(rows[0].name).toBe("Your team");
  });

  it("gives no rows when nothing is outstanding (AC 4)", () => {
    const empty = { waitingOnYou: [], waitingOnOthers: [] };
    expect(waitingOnYouRows(empty)).toEqual([]);
    expect(waitingOnOthersRows(empty)).toEqual([]);
  });
});

describe("limitRows", () => {
  it("keeps the card short and counts the rest", () => {
    expect(limitRows([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2, 3], more: 2 });
    expect(limitRows([1, 2])).toEqual({ shown: [1, 2], more: 0 });
  });
});
