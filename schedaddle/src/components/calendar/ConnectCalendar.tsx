import Image from "next/image";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import MicrosoftSignInButton from "@/components/auth/MicrosoftSignInButton";
import { CALENDAR_LABELS } from "@/components/my-week/providers";
import type { CalendarConnection } from "@/lib/calendar/calendar-access";

/**
 * Prompt to connect a calendar (PB-07), used on the dashboard and My Week.
 *
 * Signed in: one Connect button for the calendar that matches how they signed
 * in. Signed out: the sign-in buttons, which ask for calendar access after.
 * Either way the user comes back to `next`.
 */
export default function ConnectCalendar({
  connection,
  message,
  next,
}: {
  connection: CalendarConnection | null;
  message: string;
  next: string;
}) {
  const label = connection ? CALENDAR_LABELS[connection.provider] : null;

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-[14px] rounded-[12px] border border-[#dce5df] bg-white px-[20px] py-[16px]">
      <p className="text-[14px] text-[#1a1d29]">{message}</p>

      {label ? (
        // A plain <a>: this route redirects off-site, which client-side navigation can't follow.
        <a
          href={`/api/calendar/connect?force=1&next=${encodeURIComponent(next)}`}
          className="flex items-center gap-[9px] rounded-[999px] bg-[#2f7d4f] px-[16px] py-[10px] text-[13px] font-medium text-white hover:bg-[#24603c]"
        >
          <span className="flex size-[18px] items-center justify-center rounded-full bg-white">
            <Image src={label.badgeIcon} alt="" width={12} height={12} className="size-[12px]" />
          </span>
          Connect {label.name}
        </a>
      ) : (
        <div className="flex flex-wrap gap-[10px]">
          <GoogleSignInButton label="Sign In with Google" next={next} />
          <MicrosoftSignInButton label="Sign In with Microsoft" next={next} />
        </div>
      )}
    </div>
  );
}
