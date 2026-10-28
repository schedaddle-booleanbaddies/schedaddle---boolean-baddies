import Sidebar from "@/components/app/Sidebar";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getDisplayUser } from "@/lib/auth/display-user";
import { roleLabel } from "@/lib/teams/roles";

/**
 * Shell for every signed-in screen: fixed sidebar, scrolling main column.
 *
 * Pages in this group render their own <AppHeader page="..." /> and
 * <AppFooter />, so each one controls its own breadcrumb.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Looked up here because Sidebar is a client component and can't read the session.
  const [user, member] = await Promise.all([getDisplayUser(), getCurrentUser()]);

  return (
    <div className="flex min-h-screen w-full bg-white">
      {/* Under the name: their title on the current team, else their role there (PB-18). */}
      <Sidebar user={user} roleLine={member.title ?? roleLabel(member.role)} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
