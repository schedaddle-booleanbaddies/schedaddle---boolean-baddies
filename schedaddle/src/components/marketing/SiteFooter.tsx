import Link from "next/link";
import Logo from "./Logo";
import { FOOTER_COLUMNS } from "./data";

/** Figma node 340:2 — bg #F4F8F5, px-80, pt-64 pb-40, gap-40. */
export default function SiteFooter() {
  return (
    <footer id="about" className="bg-[#f4f8f5]">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[40px] px-6 pt-[64px] pb-[40px] lg:px-[80px]">
        <div className="flex flex-col items-start justify-between gap-[40px] md:flex-row">
          <div className="flex w-full max-w-[360px] flex-col items-start gap-[14px]">
            <Logo size={19} />
            <p className="w-full text-[14px] text-[#5e6471]">
              One place for schedules, availability and announcements - built
              for small teams who are tired of chasing each other across five
              apps.
            </p>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col items-start gap-[12px]">
              <h2 className="text-[12px] font-semibold tracking-[0.8px] text-[#1a1d29]">
                {col.title}
              </h2>
              {col.links.map((l) => (
                <Link
                  key={l}
                  href="#"
                  className="text-[14px] text-[#5e6471] hover:text-[#2a7047]"
                >
                  {l}
                </Link>
              ))}
            </nav>
          ))}
        </div>

        {/* Legal — node 340:26 */}
        <div className="flex w-full items-center border-t border-[#dce5df] pt-[24px] text-[13px] text-[#5e6471]">
          <p>© 2026 Schedaddle</p>
        </div>
      </div>
    </footer>
  );
}
