/**
 * Content and datasets for the marketing landing page.
 *
 * Every value here is transcribed from the Figma file
 * "Schedaddle — Web App Design", frame "Marketing Landing" (node 5:2).
 * Do not adjust these to taste — change Figma, then re-transcribe.
 */

export const DAYS = [
  { label: "Mon", date: "20" },
  { label: "Tue", date: "21" },
  { label: "Wed", date: "22" },
  { label: "Thu", date: "23" },
  { label: "Fri", date: "24" },
  { label: "Sat", date: "25" },
  { label: "Sun", date: "26" },
] as const;

/** Hero grid runs 08:00–17:00 (node 504:11). */
export const HERO_TIMES = [
  "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
] as const;

/** Poll-preview grid runs 08:00–15:00 only (node 680:6). */
export const PREVIEW_TIMES = [
  "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00",
] as const;

/** Marked day indices per row. Hero totals 16 — the "16 hours marked" label. */
export const HERO_MARKED: readonly (readonly number[])[] = [
  [0, 1, 4],    // 8a
  [0, 1, 2, 4], // 9a
  [0, 1, 2],    // 10a
  [1, 2],       // 11a
  [2, 3],       // 12p
  [3],          // 1p
  [3],          // 2p
  [], [], [],   // 3p 4p 5p
];

/** Poll preview totals 18 — a different dataset from the hero. */
export const PREVIEW_MARKED: readonly (readonly number[])[] = [
  [0, 1, 2, 4], // 8a
  [0, 1, 2, 4], // 9a
  [0, 1, 2],    // 10a
  [1, 2],       // 11a
  [2, 4],       // 12p
  [4],          // 1p
  [3, 4],       // 2p
  [],           // 3p
];

export const HERO_HOURS = HERO_MARKED.flat().length;       // 16
export const PREVIEW_HOURS = PREVIEW_MARKED.flat().length; // 18

/** Rota preview (node 672:34). Columns are Mon–Fri. */
export const ROTA: { name: string; on: number[] }[] = [
  { name: "Maya", on: [0, 1, 3] },
  { name: "Jordan", on: [1, 2, 4] },
  { name: "Marcus", on: [0, 2, 3, 4] },
  { name: "Priya", on: [1, 3, 4] },
];

export const ROTA_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

export const TEAM_MEMBERS: {
  initials: string;
  name: string;
  role: "Admin" | "Member";
}[] = [
  { initials: "RC", name: "Riley Chen", role: "Admin" },
  { initials: "M", name: "Maya Okafor", role: "Member" },
  { initials: "J", name: "Jordan Lee", role: "Member" },
  { initials: "P", name: "Priya Nair", role: "Member" },
];

export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#about", label: "About Us" },
  { href: "#pricing", label: "Pricing" },
] as const;

export const INTEGRATIONS: {
  name: string;
  src: string;
  size: number;
  badge?: string;
}[] = [
  { name: "Google Calendar", src: "/figma/integration-gcal.svg", size: 40, badge: "31" },
  { name: "Outlook", src: "/figma/integration-outlook.svg", size: 42 },
  { name: "Gmail", src: "/figma/integration-gmail.svg", size: 40 },
  { name: "Zoom", src: "/figma/integration-zoom.svg", size: 42 },
  { name: "Google Meet", src: "/figma/integration-meet.svg", size: 42 },
];

export const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: ["Features", "Availability Polls", "Shift Swap", "Announcements", "Pricing"],
  },
  { title: "Company", links: ["About Us", "Our Research", "Contact"] },
  { title: "Support", links: ["Help Center", "Privacy Policy", "Terms of Service"] },
] as const;

export type FeatureId =
  | "polls" | "shifts" | "swaps" | "announcements" | "teams" | "sync";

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
    body: "Pick your shift, pick a teammate’s, add a reason. Teammate and manager both confirm before anything changes.",
  },
  {
    id: "announcements",
    name: "Announcements",
    badge: "Teams",
    headline: "Updates that stay put",
    body: "Post once to the whole team, with replies attached. No more news buried under yesterday’s messages.",
  },
  {
    id: "teams",
    name: "Teams & Roles",
    badge: "Teams",
    headline: "One account. Every team you’re on.",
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
