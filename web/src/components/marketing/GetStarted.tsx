import Image from "next/image";
import Link from "next/link";
import { INTEGRATIONS } from "./data";

/** Figma node 356:2 — bg white, px-80 py-96, gap-72. */
export default function GetStarted() {
  return (
    <section id="pricing" className="bg-white">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-[72px] px-6 py-[96px] lg:px-[80px]">
        {/* CTA — node 680:113 */}
        <div className="flex flex-col items-center gap-[16px]">
          <p className="text-[12px] leading-[15px] font-semibold tracking-[1.6px] text-[#2f7d4f]">
            GET STARTED
          </p>
          <h2 className="text-center text-[34px] leading-[42px] font-semibold text-[#1a1d29] lg:text-[44px] lg:leading-[52px]">
            Start scheduling for free.
          </h2>
          <p className="max-w-[640px] text-center text-[18px] leading-[28px] text-[#676e7c]">
            Create a poll, share one link, and get everyone&rsquo;s times back in
            minutes. Sign up free when you want to keep your events, teams and
            announcements in one place.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-[12px] pt-[12px]">
            <Link
              href="/signup"
              className="rounded-[999px] border border-[#2f7d4f] bg-[#2f7d4f] px-[28px] py-[15px] text-[16px] leading-[22px] font-medium text-white"
            >
              Get Started It&rsquo;s Free
            </Link>
            <Link
              href="#features"
              className="rounded-[999px] border border-[#dce5df] bg-white px-[28px] py-[15px] text-[16px] leading-[22px] font-medium text-[#1a1d29]"
            >
              See how it works
            </Link>
          </div>

          <div className="flex items-center gap-[9px] rounded-[999px] bg-[#e4f0e8] py-[9px] pr-[16px] pl-[14px]">
            <Image src="/figma/icon-check.svg" alt="" width={16} height={16} className="size-[16px]" />
            <span className="text-[14px] font-medium text-[#2f7d4f]">
              No account needed to start
            </span>
          </div>
        </div>

        {/* Integrations — node 360:2 */}
        <div className="flex w-full flex-col items-center gap-[26px]">
          <p className="text-[12px] font-semibold tracking-[1.6px] text-[#2f7d4f]">
            INTEGRATIONS
          </p>
          <p className="text-center text-[17px] text-[#676e7c]">
            Works with the tools your team already has open.
          </p>
          <ul className="flex flex-wrap items-center justify-center gap-[3px]">
            {INTEGRATIONS.map((app) => (
              <li key={app.name} className="relative size-[96px] shrink-0">
                <Image
                  src="/figma/integration-tile.svg"
                  alt=""
                  width={96}
                  height={96}
                  className="absolute inset-0 size-[96px]"
                />
                <Image
                  src={app.src}
                  alt={app.name}
                  width={app.size}
                  height={app.size}
                  className="absolute"
                  style={{
                    width: app.size,
                    height: app.size,
                    left: (96 - app.size) / 2,
                    top: (96 - app.size) / 2,
                  }}
                />
                {app.badge && (
                  <span
                    className="absolute left-0 w-[96px] text-center text-[15px] font-semibold text-[#4285f4]"
                    style={{ top: 45 }}
                  >
                    {app.badge}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
