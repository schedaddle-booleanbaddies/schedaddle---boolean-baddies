import Link from "next/link";
import Logo from "@/components/marketing/Logo";

const FOOTER_LINKS = ["Help Center", "Privacy", "Terms", "Contact"];

/**
 * Frame shared by Log In (Figma 15:2) and Create Account (Figma 16:2):
 * white top bar with "Back to Home", subtle green page, footer with a hairline.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-[#f8faf8]">
      <header className="flex items-center justify-between bg-white px-6 py-[24px] lg:px-[80px]">
        <Link href="/" aria-label="Schedaddle home">
          <Logo size={18} markSize={28} />
        </Link>
        <Link href="/" className="text-[14px] leading-[20px] text-[#5e6471] hover:text-[#2a7047]">
          ← Back to Home
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-[24px]">{children}</main>

      <footer className="flex flex-wrap items-center justify-between gap-[16px] border-t border-[#dce5df] bg-[#f8faf8] px-6 py-[28px] text-[13px] text-[#5e6471] lg:px-[80px]">
        <p>© 2026 Schedaddle</p>
        <div className="flex items-center gap-[24px] font-medium">
          {FOOTER_LINKS.map((label) => (
            <Link key={label} href="#" className="hover:text-[#2a7047]">
              {label}
            </Link>
          ))}
        </div>
      </footer>
    </div>
  );
}

/** The white card (Figma 15:7 / 16:7). Log In is 440 wide with 40 padding; Create Account 480 / 36. */
export function AuthPanel({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <div
      className={`flex w-full flex-col items-start rounded-[16px] border border-[#e5e7eb] bg-white shadow-[0px_8px_24px_0px_rgba(20,26,46,0.08)] ${className}`}
    >
      {children}
    </div>
  );
}

/** "Or continue with" rule (Figma 353:2). */
export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="flex w-full items-center gap-[12px]">
      <span className="h-px min-w-px flex-1 bg-[#dce5df]" />
      <span className="text-[12px] text-[#5e6471]">{label}</span>
      <span className="h-px min-w-px flex-1 bg-[#dce5df]" />
    </div>
  );
}
