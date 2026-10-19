import Image from "next/image";
import { signIn } from "@/auth";

/**
 * Starts Microsoft sign-in for personal Outlook / Hotmail / Live accounts.
 * Like Google, signing up and logging in are the same flow, followed by the
 * calendar consent step, then the user lands on `next`.
 */
export default function MicrosoftSignInButton({
  label = "Sign Up with Microsoft",
  className = "",
  next = "/dashboard",
  shape = "rounded-[10px] py-[13px]",
}: {
  label?: string;
  className?: string;
  next?: string;
  /** Corner radius and height: the homepage and the auth pages differ slightly in Figma. */
  shape?: string;
}) {
  return (
    <form
      className={className}
      action={async () => {
        "use server";
        await signIn(
          "microsoft-entra-id",
          { redirectTo: `/api/calendar/connect?next=${encodeURIComponent(next)}` },
          { prompt: "select_account" },
        );
      }}
    >
      <button
        type="submit"
        className={`flex w-full items-center justify-center gap-[10px] border border-[#dce5df] bg-white px-[16px] hover:bg-[#f4f8f5] ${shape}`}
      >
        <Image src="/figma/sso-microsoft.svg" alt="" width={18} height={18} className="size-[18px]" />
        <span className="text-[14px] font-medium text-[#1a1d29]">{label}</span>
      </button>
    </form>
  );
}
