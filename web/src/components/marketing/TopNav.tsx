import Link from "next/link";
import Logo from "./Logo";
import { NAV_LINKS } from "./data";

export default function TopNav() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/90 backdrop-blur">
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6"
      >
        <Link href="/" aria-label="Schedaddle home" className="rounded-md">
          <Logo />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <ul className="mr-1 hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-sm text-ink/80 transition-colors hover:text-brand"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>

          <Link
            href="/login"
            className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand"
          >
            Log In
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-strong"
          >
            Get Started It&rsquo;s Free
          </Link>
        </div>
      </nav>
    </header>
  );
}
