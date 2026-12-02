"use client";

import { useState } from "react";
import { EMAIL_COMING_SOON, Field, FormError, PasswordInput, PROVIDER_FAILED, TextInput } from "./fields";

/**
 * Email + password part of Create Account (Figma 16:11 – 16:50). Email
 * accounts aren't built yet, so submitting explains that instead.
 */
export default function CreateAccountForm({ providerError }: { providerError: boolean }) {
  const [notice, setNotice] = useState<string | null>(providerError ? PROVIDER_FAILED : null);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setNotice(EMAIL_COMING_SOON);
      }}
      className="flex w-full flex-col items-start gap-[16px]"
    >
      <div className="flex w-full gap-[12px]">
        <Field label="First name" htmlFor="signup-first" gap="gap-[6px]">
          <TextInput size="md" id="signup-first" name="firstName" autoComplete="given-name" placeholder="Paul" />
        </Field>
        <Field label="Last name" htmlFor="signup-last" gap="gap-[6px]">
          <TextInput size="md" id="signup-last" name="lastName" autoComplete="family-name" placeholder="Semaan" />
        </Field>
      </div>

      <Field label="Email or phone number" htmlFor="signup-email" gap="gap-[6px]">
        <TextInput size="md" id="signup-email" name="email" autoComplete="username" placeholder="you@example.com" />
      </Field>

      <Field label="Password" htmlFor="signup-password" gap="gap-[6px]">
        <PasswordInput size="md" id="signup-password" name="password" autoComplete="new-password" placeholder="••••••••" />
      </Field>

      <Field label="Confirm password" htmlFor="signup-confirm" gap="gap-[6px]">
        <PasswordInput size="md" id="signup-confirm" name="confirmPassword" autoComplete="new-password" placeholder="••••••••" />
      </Field>

      <Field label="Invite code" hint="(optional)" htmlFor="signup-invite" gap="gap-[6px]">
        <TextInput size="md" id="signup-invite" name="inviteCode" placeholder="e.g. SCRUM1-A4F2" />
      </Field>

      {/* Figma 16:47 shows the box checked; it starts unchecked so agreeing is the user's choice. */}
      <label className="flex items-center gap-[10px]">
        <input
          type="checkbox"
          name="terms"
          className="size-[18px] shrink-0 appearance-none rounded-[5px] border border-[#dce5df] bg-white checked:border-[#2f7d4f] checked:bg-[#2f7d4f]"
        />
        <span className="text-[12px] leading-[16px] text-[#5e6471]">I agree to the Terms and Privacy Policy.</span>
      </label>

      {notice && <FormError>{notice}</FormError>}

      <button
        type="submit"
        className="w-full rounded-[10px] bg-[#2f7d4f] py-[14px] text-[14px] leading-[20px] font-medium text-white hover:bg-[#24603c]"
      >
        Create Account
      </button>
    </form>
  );
}
