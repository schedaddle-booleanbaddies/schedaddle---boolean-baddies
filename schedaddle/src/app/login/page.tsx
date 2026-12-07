import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { safeNext } from "@/lib/auth/safe-next";
import AuthLayout, { AuthDivider, AuthPanel } from "@/components/auth/AuthLayout";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import LoginForm from "@/components/auth/LoginForm";
import MicrosoftSignInButton from "@/components/auth/MicrosoftSignInButton";

export const metadata: Metadata = { title: "Log In" };

/**
 * Log In (Figma 15:2).
 *
 * Auth.js also sends people here when a sign-in step fails (?error=…). Anyone
 * still signed in — e.g. they only refused calendar access — goes on to the
 * dashboard.
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, next: nextParam } = await searchParams;
  // Where to go afterwards, e.g. back to the event page that sent them here.
  const next = safeNext(nextParam);
  if (await auth()) redirect(next);
  const otherPage = next === "/dashboard" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`;

  return (
    <AuthLayout>
      <AuthPanel className="max-w-[440px] gap-[20px] p-[24px] sm:p-[40px]">
        <div className="flex flex-col gap-[6px]">
          <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Log In</h1>
          <p className="text-[14px] leading-[20px] text-[#5e6471]">Welcome back. Sign in to your team.</p>
        </div>

        <LoginForm providerError={Boolean(error)} />

        <AuthDivider label="Or continue with" />
        <GoogleSignInButton next={next} label="Continue with Google" shape="rounded-[8px] py-[13px]" className="w-full" />
        <MicrosoftSignInButton next={next} label="Continue with Microsoft" shape="rounded-[8px] py-[13px]" className="w-full" />

        <p className="flex w-full justify-center gap-[4px] text-[14px] leading-[20px] text-[#5e6471]">
          Don&rsquo;t have an account?
          <Link href={otherPage} className="text-[#2a7047] underline hover:text-[#24603c]">
            Create one
          </Link>
        </p>
      </AuthPanel>
    </AuthLayout>
  );
}
