import Link from "next/link";
import Logo from "./Logo";
import { NAV_LINKS } from "./data";

/** Figma node 5:3 — 1440×96, px-80 py-24, bg white. */
export default function TopNav() {
  return (
    <header className="sticky top-0 z-50 bg-white">
      <nav
        aria-label="Main"
        className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-6 py-[24px] lg:px-[80px]"
      >
        <Link href="/" aria-label="Schedaddle home">
          <Logo />
        </Link>

        <div className="flex items-center gap-[14px]">
          <ul className="hidden items-center gap-[14px] md:flex">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="px-[7px] text-[16px] leading-[24px] text-[#1a1d29] hover:text-[#2f7d4f]"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>

          <Link
            href="/login"
            className="rounded-[999px] border-[1.4px] border-[#2f7d4f] bg-white px-[20px] py-[12px] text-[14px] leading-[24px] font-medium text-[#2f7d4f]"
          >
            Log In
          </Link>
          <Link
            href="/signup"
            className="rounded-[999px] bg-[#2f7d4f] px-[20px] py-[12px] text-[14px] leading-[20px] font-medium text-white"
          >
            Get Started It&rsquo;s Free
          </Link>
        </div>
      </nav>
    </header>
  );
}
