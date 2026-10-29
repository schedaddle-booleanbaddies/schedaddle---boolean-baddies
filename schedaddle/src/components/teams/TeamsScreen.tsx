import Link from "next/link";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import MicrosoftSignInButton from "@/components/auth/MicrosoftSignInButton";
import { avatarTint } from "@/lib/announcements/announcements";
import { changeRole } from "@/app/(app)/teams/actions";
import { getCurrentUser, getMemberships } from "@/lib/auth/current-user";
import { getSignedInName } from "@/lib/auth/display-user";
import {
  canChangeRoles,
  canManageSchedule,
  initialsOf,
  memberCountLabel,
  memberSubtitle,
  ROLE_PERMISSIONS,
  roleLabel,
  roleSummary,
  teamCreatedLabel,
  type TeamRole,
} from "@/lib/teams/roles";
import { loadTeamOverview } from "@/lib/teams/teams-data";
import CreateTeamDialog from "./CreateTeamDialog";
import RoleSelect from "./RoleSelect";

const PRIMARY = "rounded-[8px] bg-brand px-[20px] py-[12px] text-[15px] font-medium text-white hover:bg-brand-strong";
const SECONDARY =
  "rounded-[8px] border-[1.5px] border-ink bg-white px-[20px] py-[11px] text-[15px] font-medium text-ink hover:bg-surface-subtle";
const CARD = "rounded-[16px] border border-line bg-surface-card p-[24px]";

/** Admins and managers carry their role on a badge, in words. Members get none. */
const BADGES: Partial<Record<TeamRole, string>> = {
  admin: "bg-brand text-white",
  manager: "bg-brand-subtle text-brand-strong",
};

/** "You're an Admin of Scrum 1." The schedule page uses it too. */
export function yourRole(role: TeamRole, teamName: string): string {
  const label = roleLabel(role);
  return `You're ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label} of ${teamName}.`;
}

/**
 * Teams (Figma "Teams"). PB-18: the current team, everyone on it with their
 * role (AC 2), and what the user's own role lets them do (AC 3).
 *
 * Shared by /teams and /teams/new; the second opens the Create Team dialog
 * over it (AC 1), so Create Team is a plain link carrying
 * data-create-team-opener, where focus goes back when the dialog closes.
 *
 * Switching teams is the Team pill in the header. Signed out, or signed in
 * but not on a team yet, this is the demo team, whose roles nobody can
 * change; the notice above it says which case it is. Send Invite and Join a
 * Team are PB-19, and the Figma's Team-Specific Notifications rail isn't in
 * any story yet.
 */
export default async function TeamsScreen({ creating = false }: { creating?: boolean }) {
  const [user, { isDemo, account, teamsFailed }, signedInName] = await Promise.all([
    getCurrentUser(),
    getMemberships(),
    getSignedInName(),
  ]);
  const overview = await loadTeamOverview(user);
  const role = overview?.me.role ?? user.role;
  const managing = overview !== null && !isDemo && canChangeRoles(role);
  const changeRoleOnTeam = changeRole.bind(null, user.teamId);
  // The last admin can't step down (set_member_role), so they get no control that could only fail.
  const admins = overview?.members.filter((member) => member.role === "admin").length ?? 0;
  const onlyAdmin = managing && role === "admin" && admins === 1;
  // Signed in before PB-18: the session has a name but no account ID, so teams need a fresh sign-in.
  const signInAgain = !account && signedInName !== null;

  const signIn = (
    <>
      <GoogleSignInButton label="Sign in with Google" next="/teams/new" shape="rounded-[8px] py-[10px]" />
      <MicrosoftSignInButton label="Sign in with Microsoft" next="/teams/new" shape="rounded-[8px] py-[10px]" />
    </>
  );

  let notice: string | null = null;
  if (teamsFailed) notice = "We couldn't load your teams, so you're seeing a demo team. Refresh the page to try again.";
  else if (isDemo && account) notice = "You're not on a team yet, so you're seeing a demo team. Create a team to get started.";
  else if (isDemo && signInAgain) notice = "You're viewing a demo team. Sign in again to create your own team.";
  else if (isDemo) notice = "You're viewing a demo team. Sign in to create your own team.";

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="Teams" />

      <div className="flex flex-col gap-[5px]">
        <h1 className="text-[36px] leading-[44px] font-bold break-words text-ink">{overview?.team.name ?? user.teamName}</h1>
        {overview && (
          <p className="text-[15px] text-ink-muted">
            {memberCountLabel(overview.members.length)} ·{" "}
            {teamCreatedLabel(overview.team.createdAt, overview.team.timeZone)}
          </p>
        )}
        {overview?.team.description && (
          <p className="mt-[6px] max-w-[640px] text-[15px] break-words whitespace-pre-line text-ink">
            {overview.team.description}
          </p>
        )}
      </div>

      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] bg-[#fbf0da] px-[14px] py-[10px]">
          <p role="status" className="text-[13px] text-[#6b4b0f]">
            {notice}
          </p>
          {/* data-team-sign-in: where focus goes when the signed-out Create Team dialog closes. */}
          {!account && (
            <div data-team-sign-in className="flex flex-wrap gap-[10px]">
              {signIn}
            </div>
          )}
        </div>
      )}

      {!overview ? (
        <section role="alert" className={CARD}>
          <h2 className="text-[20px] leading-[28px] font-semibold text-ink">We couldn&apos;t load your team</h2>
          <p className="mt-[6px] text-[14px] text-ink-muted">
            Refresh the page to try again. If it keeps happening, the database may be missing migration 018.
          </p>
        </section>
      ) : (
        <div className="grid items-start gap-[24px] xl:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-labelledby="members-heading" className={CARD}>
            <h2 id="members-heading" className="text-[20px] font-semibold text-ink">
              Members
            </h2>
            <ul className="mt-[8px] flex flex-col">
              {overview.members.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center gap-x-[12px] gap-y-[8px] border-t border-line py-[14px] first:border-t-0"
                >
                  <span className="flex min-w-[180px] flex-1 items-center gap-[12px]">
                    <span
                      aria-hidden="true"
                      style={{ background: avatarTint(member.displayName) }}
                      className="flex size-[30px] shrink-0 items-center justify-center rounded-full text-[12px] font-medium text-ink"
                    >
                      {initialsOf(member.displayName)}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[15px] font-medium break-words text-ink">{member.displayName}</span>
                      <span className="text-[12px] text-ink-muted">{memberSubtitle(member)}</span>
                    </span>
                  </span>
                  {BADGES[member.role] && (
                    <span className={`rounded-[6px] px-[8px] py-[3px] text-[12px] font-medium ${BADGES[member.role]}`}>
                      {roleLabel(member.role)}
                    </span>
                  )}
                  {managing &&
                    (onlyAdmin && member.role === "admin" ? (
                      <span className="text-[12px] text-ink-muted">Only admin</span>
                    ) : (
                      <RoleSelect
                        action={changeRoleOnTeam}
                        memberId={member.id}
                        name={member.displayName}
                        role={member.role}
                      />
                    ))}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="your-role-heading" className={CARD}>
            <h2 id="your-role-heading" className="text-[20px] font-semibold text-ink">
              Your role
            </h2>
            <p className="mt-[8px] text-[15px] font-medium text-ink">{yourRole(role, overview.team.name)}</p>
            <p className="mt-[4px] text-[13px] text-ink-muted">
              {roleSummary(role)}
              {onlyAdmin && " You're the team's only admin, so make someone else an admin before you step down."}
            </p>
            <dl className="mt-[16px] flex flex-col">
              {ROLE_PERMISSIONS.map((permission) => {
                const allowed = permission.roles.includes(role);
                return (
                  <div key={permission.label} className="flex items-start justify-between gap-[12px] border-t border-line py-[10px]">
                    <dt className="text-[13px] text-ink">{permission.label}</dt>
                    {/* A symbol and a word, never colour alone. */}
                    <dd
                      className={`inline-flex shrink-0 items-center gap-[4px] rounded-[999px] px-[8px] py-[2px] text-[11px] font-semibold ${
                        allowed ? "bg-brand-subtle text-brand-strong" : "border border-line bg-white text-ink-muted"
                      }`}
                    >
                      <span aria-hidden="true">{allowed ? "✓" : "✕"}</span>
                      {allowed ? "Yes" : "No"}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        </div>
      )}

      {(canManageSchedule(role) || (account && !teamsFailed)) && (
        <div className="flex flex-wrap gap-[12px]">
          {canManageSchedule(role) && (
            <Link href={`/teams/${user.teamId}/schedule`} className={PRIMARY}>
              Open Schedule
            </Link>
          )}
          {account && !teamsFailed && (
            <Link href="/teams/new" data-create-team-opener className={SECONDARY}>
              Create Team
            </Link>
          )}
        </div>
      )}

      {creating && (
        <CreateTeamDialog
          signedIn={account !== null}
          signIn={account ? undefined : signIn}
          signInMessage={
            signInAgain ? "Sign in again to create a team. You'll be its admin." : "Sign in to create a team. You'll be its admin."
          }
        />
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
