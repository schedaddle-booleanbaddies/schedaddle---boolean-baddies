"use client";

import { useState } from "react";
import { EMAIL_COMING_SOON, Field, FormError, PasswordInput, PROVIDER_FAILED, TextInput } from "./fields";

/**
 * Email + password part of Log In (Figma 15:11 – 15:22). Email accounts aren't
 * built yet, so submitting (or Forgot password) explains that instead.
 */
export default function LoginForm({ providerError }: { providerError: boolean }) {
  const [notice, setNotice] = useState<string | null>(providerError ? PROVIDER_FAILED : null);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setNotice(EMAIL_COMING_SOON);
      }}
      className="flex w-full flex-col items-start gap-[20px]"
    >
      <Field label="Email or phone number" htmlFor="login-email" gap="gap-[8px]">
        <TextInput size="lg" id="login-email" name="email" autoComplete="username" placeholder="you@example.com" />
      </Field>

      <Field label="Password" htmlFor="login-password" gap="gap-[8px]">
        <PasswordInput size="lg" id="login-password" name="password" autoComplete="current-password" placeholder="••••••••" />
      </Field>

      <button
        type="button"
        onClick={() => setNotice(EMAIL_COMING_SOON)}
        className="text-[14px] leading-[20px] text-[#2a7047] underline hover:text-[#24603c]"
      >
        Forgot password?
      </button>

      {notice && <FormError>{notice}</FormError>}

      <button
        type="submit"
        className="w-full rounded-[10px] bg-[#2f7d4f] py-[14px] text-[14px] leading-[20px] font-medium text-white hover:bg-[#24603c]"
      >
        Log In
      </button>
    </form>
  );
}
