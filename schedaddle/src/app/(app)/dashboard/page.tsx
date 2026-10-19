import type { Metadata } from "next";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import CalendarCard from "@/components/dashboard/CalendarCard";
import GreetingRow from "@/components/dashboard/GreetingRow";
import PendingResponses from "@/components/dashboard/PendingResponses";
import StatTiles from "@/components/dashboard/StatTiles";
import ToDoCard from "@/components/dashboard/ToDoCard";
import WeekAtAGlance from "@/components/dashboard/WeekAtAGlance";
import ConnectCalendar from "@/components/calendar/ConnectCalendar";
import { getDisplayUser } from "@/lib/auth/display-user";
import { getCalendarConnection } from "@/lib/calendar/calendar-access";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Dashboard (Figma node 6:2).
 *
 * Shell, header, greeting, stat tiles and footer are built. The four widgets
 * show the Figma's sample content until their stories add real data.
 *
 *   This Week at a Glance   PB-15   components/dashboard/WeekAtAGlance.tsx
 *   To Do                   —       components/dashboard/ToDoCard.tsx
 *   Calendar                —       components/dashboard/CalendarCard.tsx
 *   Pending responses       PB-16   components/dashboard/PendingResponses.tsx
 *
 * One widget per file on purpose, so three people can work at once without
 * touching the same file.
 *
 * To Do and Calendar have no backlog story behind them. They are designed but
 * unplanned work — they need stories writing, or dropping from the screen.
 */
export default async function DashboardPage() {
  const [user, connection] = await Promise.all([getDisplayUser(), getCalendarConnection()]);

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Dashboard" />

      <div className="mt-[24px]">
        <GreetingRow name={user.firstName} subline="Friday, 17 April · 3 things need you today" />
      </div>

      {/* PB-07: signed in but skipped (or refused) calendar access. */}
      {connection && !connection.connected && (
        <div className="mt-[24px]">
          <ConnectCalendar
            connection={connection}
            next="/dashboard"
            message="Connect your calendar to see your events in Schedaddle."
          />
        </div>
      )}

      <div className="mt-[24px]">
        <StatTiles />
      </div>

      <div className="mt-[24px]">
        <WeekAtAGlance />
      </div>

      <div className="mt-[24px] grid gap-[24px] lg:grid-cols-3">
        <ToDoCard />
        <CalendarCard />
        <PendingResponses />
      </div>

      {/* At least the Figma's 24px above the footer, more on tall screens. */}
      <div className="min-h-[24px] flex-1" />
      <AppFooter />
    </div>
  );
}
