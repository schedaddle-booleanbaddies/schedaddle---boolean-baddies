/** Sample week shown in the landing hero and the first feature preview. */
export const DAYS = [
  { label: "Mon", date: "20" },
  { label: "Tue", date: "21" },
  { label: "Wed", date: "22" },
  { label: "Thu", date: "23" },
  { label: "Fri", date: "24" },
  { label: "Sat", date: "25" },
  { label: "Sun", date: "26" },
] as const;

export const TIMES = [
  "8a", "9a", "10a", "11a", "12p", "1p", "2p", "3p", "4p", "5p",
] as const;

/**
 * Marked slots as [dayIndex, timeIndex], reproducing the Figma hero exactly.
 * The length is the number shown in the "16 hours marked" label — keep them
 * in step if this list changes.
 */
export const MARKED: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [1, 0], [4, 0],
  [0, 1], [1, 1], [2, 1], [4, 1],
  [0, 2], [1, 2], [2, 2],
  [1, 3], [2, 3],
  [2, 4], [3, 4],
  [3, 5],
  [3, 6],
];

export const MARKED_HOURS = MARKED.length;

export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#about", label: "About Us" },
  { href: "#pricing", label: "Pricing" },
];

export const INTEGRATIONS = [
  "Google Calendar",
  "Outlook",
  "Gmail",
  "Zoom",
  "Google Meet",
];

export const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      "Features",
      "Availability Polls",
      "Shift Swap",
      "Announcements",
      "Pricing",
    ],
  },
  { title: "Company", links: ["About Us", "Our Research", "Contact"] },
  {
    title: "Support",
    links: ["Help Center", "Privacy Policy", "Terms of Service"],
  },
];

export type FeatureId =
  | "polls"
  | "shifts"
  | "swaps"
  | "announcements"
  | "teams"
  | "sync";

export const FEATURES: {
  id: FeatureId;
  name: string;
  badge: string | null;
  headline: string;
  body: string;
}[] = [
  {
    id: "polls",
    name: "Availability Polls",
    badge: "Free",
    headline: "Find a time that works for everyone",
    body: "Drag across a week grid to mark when you are free, share one link, and watch the best slots surface on their own. No account needed.",
  },
  {
    id: "shifts",
    name: "Shift Scheduling",
    badge: "Teams",
    headline: "Build the week around real availability",
    body: "Assign shifts against what people actually submitted, so nobody is ever put on a shift they cannot work.",
  },
  {
    id: "swaps",
    name: "Shift Swaps",
    badge: "Teams",
    headline: "Swap shifts without the group chat",
    body: "Pick your shift, pick a teammate's, add a reason. Teammate and manager both confirm before anything changes.",
  },
  {
    id: "announcements",
    name: "Announcements",
    badge: "Teams",
    headline: "Updates that stay put",
    body: "Post once to the whole team, with replies attached. No more news buried under yesterday's messages.",
  },
  {
    id: "teams",
    name: "Teams & Roles",
    badge: "Teams",
    headline: "One account. Every team you're on.",
    body: "Invite codes that expire, admins who control the schedule, and members who only see what they need.",
  },
  {
    id: "sync",
    name: "Calendar Sync",
    badge: null,
    headline: "Confirmed shifts land in your calendar",
    body: "Push a confirmed shift straight into Google Calendar or Outlook, so Schedaddle fits the tools you already open.",
  },
];
