import Sidebar from "@/components/app/Sidebar";
import { getDisplayUser } from "@/lib/auth/display-user";

/**
 * Shell for every signed-in screen: fixed sidebar, scrolling main column.
 *
 * Pages in this group render their own <AppHeader page="..." /> and
 * <AppFooter />, so each one controls its own breadcrumb.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Looked up here because Sidebar is a client component and can't read the session.
  const user = await getDisplayUser();

  return (
    <div className="flex min-h-screen w-full bg-white">
      <Sidebar user={user} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
