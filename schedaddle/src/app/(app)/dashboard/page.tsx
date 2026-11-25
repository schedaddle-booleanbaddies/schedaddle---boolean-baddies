import type { Metadata } from "next";
import { DateTime } from "luxon";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import CalendarCard from "@/components/dashboard/CalendarCard";
import CustomiseDashboard from "@/components/dashboard/CustomiseDashboard";
import GreetingRow from "@/components/dashboard/GreetingRow";
import LatestAnnouncements from "@/components/dashboard/LatestAnnouncements";
import PendingResponses from "@/components/dashboard/PendingResponses";
import StatTiles from "@/components/dashboard/StatTiles";
import ToDoCard from "@/components/dashboard/ToDoCard";
import WeekAtAGlance from "@/components/dashboard/WeekAtAGlance";
import CalendarReminder from "@/components/dashboard/CalendarReminder";
import { CALENDAR_LABELS } from "@/components/my-week/providers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getDisplayUser } from "@/lib/auth/display-user";
import { getCalendarConnection } from "@/lib/calendar/calendar-access";
import { REMINDER_COOKIE, showCalendarReminder } from "@/lib/calendar/reminder";
import { dismissCalendarReminder } from "@/lib/calendar/reminder-actions";
import { DEFAULT_ZONE } from "@/lib/calendar/week-events";
import { greetingFor, todayLabel } from "@/lib/dashboard/today";
import { dashboardRows, type CardId } from "@/lib/dashboard/layout";
import { loadDashboardLayout } from "@/lib/dashboard/layout-data";
import { saveDashboardLayout } from "./actions";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Dashboard (Figma node 6:2).
 *
 * Shell, header, greeting, stat tiles and footer are built. The cards below
 * show the Figma's sample content until their stories add real data.
 *
 *   Quick stats             —       components/dashboard/StatTiles.tsx
 *   This Week at a Glance   PB-15   components/dashboard/WeekAtAGlance.tsx
 *   To Do                   —       components/dashboard/ToDoCard.tsx
 *   Calendar                —       components/dashboard/CalendarCard.tsx
 *   Pending responses       PB-16   components/dashboard/PendingResponses.tsx
 *   Latest announcements    PB-17   components/dashboard/LatestAnnouncements.tsx
 *
 * One widget per file on purpose, so three people can work at once without
 * touching the same file. Which cards show, and in what order, is the
 * member's saved layout (PB-14, lib/dashboard/layout.ts). A new card needs an
 * entry there and one here.
 *
 * To Do and Calendar have no backlog story behind them. They are designed but
 * unplanned work — they need stories writing, or dropping from the screen.
 */
const CARDS: Record<CardId, () => ReactNode> = {
  stats: () => <StatTiles />,
  week: () => <WeekAtAGlance />,
  todo: () => <ToDoCard />,
  calendar: () => <CalendarCard />,
  pending: () => <PendingResponses />,
  announcements: () => <LatestAnnouncements />,
};

export default async function DashboardPage() {
  const [user, connection, { layout, loaded }, { teamId }, cookieStore] = await Promise.all([
    getDisplayUser(),
    getCalendarConnection(),
    loadDashboardLayout(),
    getCurrentUser(),
    cookies(),
  ]);

  // The team's zone until the Dashboard reads each team's own (PB-24).
  const now = DateTime.now().setZone(DEFAULT_ZONE);

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Dashboard" />

      {/* PB-23: a second chance to connect the calendar skipped at sign-in (PB-07). */}
      {connection && showCalendarReminder(connection, cookieStore.get(REMINDER_COOKIE)?.value) && (
        <div className="mt-[24px]">
          <CalendarReminder
            calendarName={CALENDAR_LABELS[connection.provider].name}
            dismiss={dismissCalendarReminder}
          />
        </div>
      )}

      <div className="mt-[24px]">
        <GreetingRow
          greeting={greetingFor(now)}
          name={user.firstName}
          subline={todayLabel(now)}
          action={<CustomiseDashboard layout={layout} loaded={loaded} save={saveDashboardLayout.bind(null, teamId)} />}
        />
      </div>

      {dashboardRows(layout).map((row) =>
        row.kind === "wide" ? (
          <div key={row.id} className="mt-[24px]">
            {CARDS[row.id]()}
          </div>
        ) : (
          <div key={row.ids.join("+")} className="mt-[24px] grid gap-[24px] lg:grid-cols-3">
            {row.ids.map((id) => (
              <div key={id} className="min-w-0">
                {CARDS[id]()}
              </div>
            ))}
          </div>
        ),
      )}

      {/* At least the Figma's 24px above the footer, more on tall screens. */}
      <div className="min-h-[24px] flex-1" />
      <AppFooter />
    </div>
  );
}
