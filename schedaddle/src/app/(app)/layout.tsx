import Sidebar from "@/components/app/Sidebar";

/**
 * Shell for every signed-in screen: fixed sidebar, scrolling main column.
 *
 * Pages in this group render their own <AppHeader page="..." /> and
 * <AppFooter />, so each one controls its own breadcrumb.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-white">
      <Sidebar />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
