import Image from "next/image";
import HeroGrid from "./HeroGrid";
import { HERO_HOURS } from "./data";

/** Figma node 5:12 — px-80 py-90, gap-56. Pitch 470, Create Column 590. */

const label = "text-[12px] font-medium text-[#1a1d29]";
const inputBox =
  "flex items-center rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[12px] text-[14px] text-[#1a1d29]";

function Select({ value }: { value: string }) {
  return (
    <div className={`${inputBox} gap-[8px] font-medium`}>
      {value}
      <Image src="/figma/icon-chevron.svg" alt="" width={13} height={13} className="size-[13px]" />
    </div>
  );
}

export default function Hero() {
  return (
    <section className="bg-white">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center justify-center gap-[56px] px-6 py-[64px] lg:flex-row lg:px-[80px] lg:py-[90px]">
        {/* Pitch — node 497:2 */}
        <div className="flex w-full flex-col items-start gap-[20px] lg:w-[470px]">
          <p className="text-[14px] leading-[20px] font-medium text-[#2f7d4f]">
            Designed for Real Teams &amp; Real Issues.
          </p>
          <h1 className="text-[40px] leading-[46px] font-semibold text-[#1a1d29] lg:text-[52px] lg:leading-[58px]">
            Stop texting your team.
            <br />
            Start scheduling smarter.
          </h1>
          <p className="w-full text-[17px] text-[#676e7c]">
            Find a time that works, share the schedule, and stop chasing people
            across five apps.
          </p>
          <div className="flex items-center gap-[9px] rounded-[999px] bg-[#e4f0e8] py-[9px] pr-[16px] pl-[14px]">
            <Image src="/figma/icon-check.svg" alt="" width={16} height={16} className="size-[16px]" />
            <span className="text-[14px] font-medium text-[#2f7d4f]">
              No account needed to start
            </span>
          </div>
        </div>

        {/* Create Column — node 514:2 */}
        <div className="flex w-full flex-col items-center gap-[18px] lg:w-[590px]">
          {/* Availability Creator — node 504:2 */}
          <div className="flex w-full flex-col items-start gap-[16px] rounded-[16px] border border-[#dce5df] bg-white p-[26px] shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)]">
            <div className="flex w-full flex-col items-start gap-[6px]">
              <span className={label}>What are you scheduling?</span>
              <div className={`${inputBox} w-full`}>Scrum 1 standup</div>
            </div>

            <div className="flex w-full flex-wrap items-start gap-[10px]">
              <div className="flex min-w-px flex-1 flex-col items-start gap-[6px]">
                <span className={label}>Your name</span>
                <div className={`${inputBox} w-full`}>Riley Chen</div>
              </div>
              <div className="flex flex-col items-start gap-[6px]">
                <span className={label}>Which week?</span>
                <Select value="Week of 20 April" />
              </div>
              <div className="flex flex-col items-start gap-[6px]">
                <span className={label}>Slot size</span>
                <Select value="1 hour" />
              </div>
            </div>

            <p className="text-[15px] font-semibold text-[#1a1d29]">
              Now drag across the times you are free
            </p>

            <HeroGrid />

            <p className="w-full text-[12px] font-medium text-[#2f7d4f]">
              {HERO_HOURS} hours marked
            </p>

            <div className="flex w-full items-center justify-center gap-[9px] rounded-[10px] bg-[#2f7d4f] py-[15px]">
              <Image src="/figma/icon-copy.svg" alt="" width={17} height={17} className="size-[17px]" />
              <span className="text-[16px] font-medium text-white">
                Create &amp; Copy Link
              </span>
            </div>

            <p className="w-full text-center text-[12px] text-[#676e7c]">
              No sign-up. Share the link and everyone adds their times on the
              same page.
            </p>
          </div>

          {/* Divider — node 514:3 */}
          <div className="flex w-full items-center gap-[12px]">
            <span className="h-px min-w-px flex-1 bg-[#dce5df]" />
            <span className="text-[12px] text-[#676e7c]">
              or sign up to keep your events
            </span>
            <span className="h-px min-w-px flex-1 bg-[#dce5df]" />
          </div>

          {/* SSO — node 514:7 */}
          <div className="flex w-full items-start gap-[12px]">
            {[
              { label: "Sign Up with Google", src: "/figma/sso-google.svg" },
              { label: "Sign Up with Microsoft", src: "/figma/sso-microsoft.svg" },
            ].map((b) => (
              <div
                key={b.label}
                className="flex min-w-px flex-1 items-center justify-center gap-[10px] rounded-[10px] border border-[#dce5df] bg-white px-[16px] py-[13px]"
              >
                <Image src={b.src} alt="" width={18} height={18} className="size-[18px]" />
                <span className="text-[14px] font-medium text-[#1a1d29]">{b.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
