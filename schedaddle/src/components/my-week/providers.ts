import type { CalendarProvider } from "@/lib/calendar/calendar-access";

/** How each connected calendar is labelled on My Week. Google icons are from Figma 463:7 / 463:32. */
export const CALENDAR_LABELS: Record<CalendarProvider, { name: string; badgeIcon: string; eventIcon: string }> = {
  google: {
    name: "Google Calendar",
    badgeIcon: "/figma/week-calendar-logo.svg",
    eventIcon: "/figma/week-event-gcal.svg",
  },
  "microsoft-entra-id": {
    name: "Outlook Calendar",
    badgeIcon: "/figma/integration-outlook.svg",
    eventIcon: "/figma/integration-outlook.svg",
  },
};
