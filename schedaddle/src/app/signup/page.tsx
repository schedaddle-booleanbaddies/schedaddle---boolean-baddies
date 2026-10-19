import type { Metadata } from "next";
import AuthCard from "@/components/auth/AuthCard";

export const metadata: Metadata = { title: "Sign Up" };

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const { error } = await searchParams;
  return <AuthCard mode="signup" error={typeof error === "string" ? error : undefined} />;
}
