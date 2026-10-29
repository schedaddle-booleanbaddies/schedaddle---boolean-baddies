/**
 * Sidebar navigation (Figma node 6:3).
 *
 * Dashboard, Availability, My Week, Teams, Shift Swap and Announcements exist
 * (/shift-swap sends you to your own swap link). The rest are screens other
 * backlog items will add. Links are here so the shell is complete; they will
 * 404 until those pages land.
 */
export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "/figma/nav-dashboard.svg" },
  { href: "/availability", label: "Availability", icon: "/figma/nav-availability.svg" },
  { href: "/my-week", label: "My Week", icon: "/figma/nav-my-week.svg" },
  { href: "/teams", label: "Teams", icon: "/figma/nav-teams.svg" },
  { href: "/shift-swap", label: "Shift Swap", icon: "/figma/nav-shift-swap.svg" },
  { href: "/announcements", label: "Announcements", icon: "/figma/nav-announcements.svg" },
  { href: "/settings", label: "Settings", icon: "/figma/nav-settings.svg" },
] as const;

/** The demo user, shown when nobody is signed in (see lib/auth/current-user.ts). */
export const CURRENT_USER = {
  name: "Riley Chen",
  initials: "RC",
} as const;
