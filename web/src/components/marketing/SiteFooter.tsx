import Link from "next/link";
import Logo from "./Logo";
import { FOOTER_COLUMNS } from "./data";

export default function SiteFooter() {
  return (
    <footer id="about" className="border-t border-line bg-surface-card">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-xs leading-relaxed text-ink-muted">
            One place for schedules, availability and announcements — built for
            small teams who are tired of chasing each other across five apps.
          </p>
        </div>

        {FOOTER_COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-xs font-semibold text-ink">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l}>
                  <Link
                    href="#"
                    className="text-xs text-ink-muted transition-colors hover:text-brand"
                  >
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 border-t border-line px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} Schedaddle</p>
        <p>CECS 491B · Boolean Baddies · California State University, Long Beach</p>
      </div>
    </footer>
  );
}
