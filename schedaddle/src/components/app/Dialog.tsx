"use client";

import { useEffect, useRef, type ReactNode } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog over a dimmed page, as in the Figma's Customise Dashboard
 * and Compose Announcement.
 *
 * Keeps keyboard focus inside while open (Tab and Shift+Tab wrap around),
 * closes on Escape, stops the page behind from scrolling, and on close puts
 * focus back where it was — or, when the opener was replaced by a page
 * change, on the first element matching `returnFocusTo` — unless another
 * dialog has opened in its place.
 */
export default function Dialog({
  labelledBy,
  describedBy,
  onClose,
  closeDisabled = false,
  returnFocusTo,
  className = "",
  children,
}: {
  labelledBy: string;
  describedBy?: string;
  /** Escape. Also call it from the dialog's own Cancel button. */
  onClose: () => void;
  /** E.g. while saving, so Escape can't interrupt. */
  closeDisabled?: boolean;
  /** CSS selector to focus on close if the original opener is gone. */
  returnFocusTo?: string;
  className?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const mounted = useRef(false);
  // Read in the keydown handler, so the latest values apply without re-running the effect.
  const latest = useRef({ onClose, closeDisabled });
  useEffect(() => {
    latest.current = { onClose, closeDisabled };
  });

  useEffect(() => {
    mounted.current = true;
    // Only on the first mount: React runs effects twice in development, and by
    // the second run focus is already inside the dialog. After a page change
    // (Compose) focus is on <body>, which isn't worth returning to.
    if (!opener.current) {
      const active = document.activeElement as HTMLElement | null;
      opener.current = active && active !== document.body ? active : null;
    }
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    // Children that focus something themselves (autoFocus, effects) win.
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      const box = panel.current;
      if (!box) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (!latest.current.closeDisabled) latest.current.onClose();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (element) => element.offsetParent !== null,
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      const active = document.activeElement;
      // Focus can end up outside after a click on the dimmed page: bring it back.
      if (!first || !last || !box.contains(active)) {
        event.preventDefault();
        (first ?? box).focus();
      } else if (event.shiftKey && (active === first || active === box)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);

    return () => {
      mounted.current = false;
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      // From the next frame: skipped if this was React's development re-run
      // rather than a real close. When closing navigated (Compose), the new
      // page may take a few frames to render, so keep looking for ~half a second.
      let frames = 0;
      const restore = () => {
        if (mounted.current) return;
        // Another dialog opened in its place (Create Team goes on to Invite Members): focus stays there.
        if (document.querySelector('[aria-modal="true"]')) return;
        const previous = opener.current;
        const target = previous?.isConnected
          ? previous
          : returnFocusTo
            ? document.querySelector<HTMLElement>(returnFocusTo)
            : null;
        if (target) target.focus();
        else if (returnFocusTo && ++frames < 30) requestAnimationFrame(restore);
      };
      requestAnimationFrame(restore);
    };
  }, [returnFocusTo]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(26,29,41,0.45)] px-[16px] py-[24px]">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`flex max-h-full w-full max-w-[520px] flex-col overflow-y-auto rounded-[16px] border border-[#e5e7eb] bg-white p-[24px] focus:outline-none sm:p-[32px] ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
