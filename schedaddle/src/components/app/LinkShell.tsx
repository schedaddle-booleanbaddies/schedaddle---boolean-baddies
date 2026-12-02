import Link from "next/link";
import Logo from "@/components/marketing/Logo";
import AppFooter from "./AppFooter";

/**
 * Frame for pages reached from a personal link rather than signed in, such
 * as a poll invite. Same header line and footer as the app (Figma 337:2,
 * 337:94), without the sidebar: the link says who you are, not a login.
 */
export default function LinkShell({
  breadcrumb,
  who,
  children,
}: {
  breadcrumb: string;
  /** Who the link is for, e.g. "Maya Alvarez". */
  who: string;
  children: React.ReactNode;
}) {
  const initials = who
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#1a1d29]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-[24px] px-[24px] py-[32px] lg:px-[56px] lg:py-[48px]">
        <div className="flex items-center justify-between border-b border-[#dce5df] pb-[16px]">
          <div className="flex items-center gap-[16px]">
            <Link href="/" aria-label="Schedaddle home">
              <Logo size={18} markSize={28} />
            </Link>
            <span className="hidden text-[13px] text-[#5e6471] sm:inline">{breadcrumb}</span>
          </div>
          <span className="flex items-center gap-[9px]">
            <span className="flex size-[30px] items-center justify-center rounded-full bg-[#2f7d4f] text-[11px] font-semibold text-white">
              {initials}
            </span>
            <span className="text-[13px] font-medium text-[#1a1d29]">{who}</span>
          </span>
        </div>
        {children}
        <div className="flex-1" />
        <AppFooter />
      </div>
    </div>
  );
}
