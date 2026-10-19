import Image from "next/image";
import { signIn } from "@/auth";

/**
 * Starts Google sign-in. Signing up and logging in are the same flow:
 * a first-time Google user gets a session just like a returning one.
 */
export default function GoogleSignInButton({
  label = "Sign Up with Google",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <form
      className={className}
      action={async () => {
        "use server";
        await signIn("google", { redirectTo: "/dashboard" });
      }}
    >
      <button
        type="submit"
        className="flex w-full items-center justify-center gap-[10px] rounded-[10px] border border-[#dce5df] bg-white px-[16px] py-[13px] hover:bg-[#f4f8f5]"
      >
        <Image src="/figma/sso-google.svg" alt="" width={18} height={18} className="size-[18px]" />
        <span className="text-[14px] font-medium text-[#1a1d29]">{label}</span>
      </button>
    </form>
  );
}
