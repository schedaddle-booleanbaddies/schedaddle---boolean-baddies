"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * Who this browser is on an event: the guest's response and the token that
 * lets them edit it (005). Kept in localStorage per event, which is what lets
 * a guest "close this tab and come back with the link" without an account.
 */
export type GuestIdentity = {
  responseId: string;
  token: string;
  name: string;
};

const storageKey = (eventId: string) => `schedaddle:event:${eventId}:guest`;

/** Same-tab writes don't fire "storage", so writes announce themselves. */
const CHANGE_EVENT = "schedaddle:guest-identity";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Fallback when storage is blocked, so the page still works for this visit. */
const memory = new Map<string, string>();

function read(eventId: string): string | null {
  try {
    const stored = window.localStorage.getItem(storageKey(eventId));
    if (stored) return stored;
  } catch {
    // Private windows and blocked storage: the guest just isn't remembered.
  }
  return memory.get(eventId) ?? null;
}

function parse(raw: string | null): GuestIdentity | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return typeof value?.responseId === "string" &&
      typeof value?.token === "string" &&
      typeof value?.name === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

export function useGuestIdentity(eventId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(eventId),
    () => null
  );
  const identity = useMemo(() => parse(raw), [raw]);

  const setIdentity = useCallback(
    (next: GuestIdentity | null) => {
      const value = next ? JSON.stringify(next) : null;
      if (value) memory.set(eventId, value);
      else memory.delete(eventId);

      try {
        if (value) window.localStorage.setItem(storageKey(eventId), value);
        else window.localStorage.removeItem(storageKey(eventId));
      } catch {
        // Not remembered across visits; the in-memory copy covers this one.
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [eventId]
  );

  return [identity, setIdentity] as const;
}
