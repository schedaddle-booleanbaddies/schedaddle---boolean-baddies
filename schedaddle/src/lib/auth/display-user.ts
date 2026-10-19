import { auth } from "@/auth";
import { CURRENT_USER } from "@/components/app/navigation";

export type DisplayUser = { name: string; firstName: string; initials: string };

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/**
 * The name shown in the app chrome: the Google or Microsoft account name when
 * someone is signed in, otherwise the demo user so logged-out demos still work.
 *
 * Display only — database access still goes through getCurrentUser
 * (./current-user.ts) until accounts are stored.
 */
export async function getDisplayUser(): Promise<DisplayUser> {
  const session = await auth();
  const name = session?.user?.name?.trim() || CURRENT_USER.name;

  return {
    name,
    firstName: name.split(/\s+/)[0]!,
    initials: initialsOf(name),
  };
}
