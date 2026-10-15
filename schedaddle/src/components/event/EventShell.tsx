import Link from "next/link";
import Logo from "@/components/marketing/Logo";

const FOOTER_LINKS = ["Help Center", "Privacy", "Terms", "Contact"];

/** The no-account event pages' frame: brand bar and footer (Figma 581:3, 581:264). */
export default function EventShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f8faf8] font-sans text-[#1a1d29]">
      <header className="bg-white">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-[24px] lg:px-[80px]">
          <Link href="/" aria-label="Schedaddle home">
            <Logo size={18} markSize={28} />
          </Link>
          <Link href="/" className="text-[14px] leading-[20px] text-[#676e7c] hover:text-[#1a1d29]">
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-[32px] lg:px-[80px]">{children}</main>

      <footer className="border-t border-[#dce5df] bg-[#f8faf8]">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[12px] px-6 py-[28px] text-[13px] text-[#676e7c] sm:flex-row sm:items-center sm:justify-between lg:px-[80px]">
          <p>© 2026 Schedaddle</p>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-[24px] font-medium">
            {FOOTER_LINKS.map((label) => (
              <Link key={label} href="#" className="hover:text-[#1a1d29]">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
