import { CURRENT_USER } from "@/components/app/navigation";

/**
 * Who is using the app.
 *
 * STAND-IN until login exists. Everyone is Riley Chen on the Scrum 1 demo
 * team (supabase/seeds/pb05_demo_team.sql), and the member token is the
 * demo value set by supabase/seeds/pb02_demo_availability.sql. Database
 * functions check the token, the same way PB-05's manager link works.
 *
 * This is the auth seam: when login lands, replace the body of
 * getCurrentUser with the signed-in member and nothing that calls it needs
 * to change. Only import it from server code, so the token never reaches
 * the browser.
 */

export type CurrentUser = {
  memberId: string;
  teamId: string;
  memberToken: string;
  name: string;
  initials: string;
};

export async function getCurrentUser(): Promise<CurrentUser> {
  return {
    memberId: "b0000000-0000-4000-8000-000000000006",
    teamId: "a0000000-0000-4000-8000-000000000001",
    memberToken: "f26f6963-30b4-4aa5-a9f6-4a1c381ec91d",
    name: CURRENT_USER.name,
    initials: CURRENT_USER.initials,
  };
}
