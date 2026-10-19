import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import TopNav from "@/components/marketing/TopNav";
import GoogleSignInButton from "./GoogleSignInButton";

/** Shared body of /signup and /login — both use the same Google flow. */
export default async function AuthCard({
  mode,
  error,
}: {
  mode: "signup" | "login";
  error?: string;
}) {
  if (await auth()) redirect("/dashboard");

  const signup = mode === "signup";

  return (
    <>
      <TopNav />
      <main className="flex flex-1 items-start justify-center bg-[#f4f8f5] px-6 py-[64px]">
        <div className="flex w-full max-w-[420px] flex-col gap-[20px] rounded-[16px] border border-[#dce5df] bg-white p-[32px]">
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-[26px] font-semibold text-[#1a1d29]">
              {signup ? "Create your account" : "Welcome back"}
            </h1>
            <p className="text-[14px] text-[#676e7c]">
              {signup
                ? "Sign up free to keep your events, teams and schedules in one place."
                : "Log in to see your schedule and teams."}
            </p>
          </div>

          {error && (
            <p role="alert" className="rounded-[8px] bg-[#fdecea] px-[14px] py-[10px] text-[13px] text-[#8a1c12]">
              Google sign-in didn&rsquo;t work. Please try again.
            </p>
          )}

          <GoogleSignInButton label={signup ? "Sign Up with Google" : "Log In with Google"} />

          <p className="text-center text-[13px] text-[#676e7c]">
            {signup ? "Already have an account? " : "New to Schedaddle? "}
            <Link
              href={signup ? "/login" : "/signup"}
              className="font-medium text-[#2f7d4f] hover:underline"
            >
              {signup ? "Log in" : "Sign up"}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
