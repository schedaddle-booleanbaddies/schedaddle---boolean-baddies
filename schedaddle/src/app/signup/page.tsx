import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import AuthLayout, { AuthDivider, AuthPanel } from "@/components/auth/AuthLayout";
import CreateAccountForm from "@/components/auth/CreateAccountForm";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import MicrosoftSignInButton from "@/components/auth/MicrosoftSignInButton";

export const metadata: Metadata = { title: "Create Account" };

/** Create Account (Figma 16:2) — where "Get Started It's Free" leads. */
export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  if (await auth()) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <AuthLayout>
      <AuthPanel className="max-w-[480px] gap-[16px] p-[24px] sm:p-[36px]">
        <div className="flex flex-col gap-[4px]">
          <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Create Account</h1>
          <p className="text-[14px] leading-[20px] text-[#676e7c]">Start scheduling smarter. Free during pilot.</p>
        </div>

        <CreateAccountForm providerError={Boolean(error)} />

        <AuthDivider label="Or sign up with" />
        <GoogleSignInButton label="Sign Up with Google" shape="rounded-[8px] py-[12px]" className="w-full" />
        <MicrosoftSignInButton label="Sign Up with Microsoft" shape="rounded-[8px] py-[12px]" className="w-full" />

        <p className="flex w-full justify-center gap-[4px] text-[14px] leading-[20px] text-[#676e7c]">
          Already have an account?
          <Link href="/login" className="text-[#2f7d4f] underline hover:text-[#24603c]">
            Log In
          </Link>
        </p>
      </AuthPanel>
    </AuthLayout>
  );
}
