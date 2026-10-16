"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * Who this browser is on an event: the guest's response and the token that
 * lets them edit it (005). Kept in localStorage per event, which is what lets
 * a guest "close this tab and come back with the link" without an account.
 *
 * The event's creator also keeps its organizer token here (010), which is
 * how the event page knows to show them their private results link.
 */
export type GuestIdentity = {
  responseId: string;
  token: string;
  name: string;
};

const guestKey = (eventId: string) => `schedaddle:event:${eventId}:guest`;
const organizerKey = (eventId: string) => `schedaddle:event:${eventId}:organizer`;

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

function read(key: string): string | null {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored) return stored;
  } catch {
    // Private windows and blocked storage: the guest just isn't remembered.
  }
  return memory.get(key) ?? null;
}

function write(key: string, value: string | null) {
  if (value) memory.set(key, value);
  else memory.delete(key);

  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Not remembered across visits; the in-memory copy covers this one.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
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

/** Remember a guest before their event page has loaded, e.g. right after creating it. */
export function rememberGuest(eventId: string, identity: GuestIdentity) {
  write(guestKey(eventId), JSON.stringify(identity));
}

/** Remember that this browser created the event, with its organizer token. */
export function rememberOrganizer(eventId: string, organizerToken: string) {
  write(organizerKey(eventId), organizerToken);
}

export function useGuestIdentity(eventId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(guestKey(eventId)),
    () => null
  );
  const identity = useMemo(() => parse(raw), [raw]);

  const setIdentity = useCallback(
    (next: GuestIdentity | null) => write(guestKey(eventId), next ? JSON.stringify(next) : null),
    [eventId]
  );

  return [identity, setIdentity] as const;
}

/** The organizer token, if this browser created the event; otherwise null. */
export function useOrganizerToken(eventId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(organizerKey(eventId)),
    () => null
  );
}
