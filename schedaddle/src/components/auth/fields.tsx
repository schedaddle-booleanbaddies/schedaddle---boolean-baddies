"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Inputs for Log In (Figma 15:13, "lg") and Create Account (Figma 16:15, "md").
 * Same look, different size.
 */
export type FieldSize = "lg" | "md";

const BOX = "w-full rounded-[10px] border border-[#e5e7eb] bg-[#f8f9fb] focus-within:border-[#2f7d4f]";
const TEXT = {
  lg: "px-[16px] text-[16px] leading-[24px]",
  md: "px-[14px] text-[14px] leading-[20px]",
};
const INPUT = "w-full bg-transparent text-[#1a1d29] outline-none placeholder:text-[#676e7c]";

export function Field({
  label,
  hint,
  htmlFor,
  gap,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor: string;
  /** Figma: 8px on Log In, 6px on Create Account. */
  gap: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex w-full min-w-0 flex-col ${gap}`}>
      <label htmlFor={htmlFor} className="flex items-center gap-[6px]">
        <span className="text-[14px] leading-[20px] font-medium text-[#1a1d29]">{label}</span>
        {hint && <span className="text-[12px] leading-[16px] text-[#676e7c]">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

export function TextInput({
  size,
  ...props
}: { size: FieldSize } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">) {
  const padY = size === "lg" ? "py-[14px]" : "py-[12px]";
  return <input {...props} className={`${BOX} ${TEXT[size]} ${padY} ${INPUT}`} />;
}

/** Password box with the eye button (Figma 411:2) that shows or hides what's typed. */
export function PasswordInput({
  size,
  ...props
}: { size: FieldSize } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "type">) {
  const [visible, setVisible] = useState(false);
  const icon =
    size === "lg"
      ? { src: "/figma/auth-reveal-password.svg", px: 20 }
      : { src: "/figma/auth-reveal-password-sm.svg", px: 18 };

  return (
    <div className={`${BOX} ${TEXT[size]} flex items-center gap-[8px] ${size === "lg" ? "h-[52px]" : "h-[44px]"}`}>
      <input {...props} type={visible ? "text" : "password"} className={INPUT} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className={`shrink-0 rounded ${visible ? "opacity-100" : "opacity-80 hover:opacity-100"}`}
      >
        <Image src={icon.src} alt="" width={icon.px} height={icon.px} style={{ width: icon.px, height: icon.px }} />
      </button>
    </div>
  );
}

/** Red error line under a field (Figma 423:86). */
export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex w-full items-center gap-[7px] text-[13px] text-[#9c3a37]">
      <Image src="/figma/auth-error.svg" alt="" width={14} height={14} className="size-[14px] shrink-0" />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/** Email accounts don't exist yet; Google and Microsoft do. */
export const EMAIL_COMING_SOON = "Email sign-in is coming soon. Use Google or Microsoft for now.";

/** Shown when Auth.js sends someone back here with ?error=… */
export const PROVIDER_FAILED = "Sign-in didn't work. Please try again.";
