import Link from "next/link";
import { notFound } from "next/navigation";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import MicrosoftSignInButton from "@/components/auth/MicrosoftSignInButton";
import { avatarTint } from "@/lib/announcements/announcements";
import { changeRole, regenerateInvite, removeMember } from "@/app/(app)/teams/actions";
import { getCurrentUser, getMembershipFor, getMemberships } from "@/lib/auth/current-user";
import { getSignedInName } from "@/lib/auth/display-user";
import { expiryLabel, joinPath } from "@/lib/teams/invites";
import {
  canChangeRoles,
  canInvite,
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
import { loadTeamInvite, loadTeamOverview } from "@/lib/teams/teams-data";
import CreateTeamDialog from "./CreateTeamDialog";
import InviteDialog, { type InviteShown } from "./InviteDialog";
import JoinTeamDialog from "./JoinTeamDialog";
import RemoveMemberButton from "./RemoveMemberButton";
import RoleSelect from "./RoleSelect";

const PRIMARY = "rounded-[8px] bg-brand px-[20px] py-[12px] text-[15px] font-medium text-white hover:bg-brand-strong";
const SECONDARY =
  "rounded-[8px] border-[1.5px] border-ink bg-white px-[20px] py-[11px] text-[15px] font-medium text-ink hover:bg-surface-subtle";
const CARD = "rounded-[16px] border border-line bg-surface-card p-[24px]";

/** Every member's role on a badge, in words (PB-18 AC 1); admins and managers stand out. */
const BADGES: Record<TeamRole, string> = {
  admin: "bg-brand text-white",
  manager: "bg-brand-subtle text-brand-strong",
  member: "border border-line bg-white text-ink-muted",
};

/** "an Admin", "a Member". */
function aRole(role: TeamRole): string {
  const label = roleLabel(role);
  return `${/^[aeiou]/i.test(label) ? "an" : "a"} ${label}`;
}

/** "You're an Admin of Scrum 1." The schedule page uses it too. */
export function yourRole(role: TeamRole, teamName: string): string {
  return `You're ${aRole(role)} of ${teamName}.`;
}

/**
 * Teams (Figma "Teams"). PB-18: the current team, everyone on it with their
 * role (AC 2), and what the user's own role lets them do (AC 3).
 *
 * Shared by /teams, /teams/new, /teams/join and /teams/[teamId]/invite;
 * the last three open Create a Team (PB-18 AC 1), Join a Team (PB-19 AC 2)
 * or Invite Members (PB-19 AC 1) over it, so Create Team, Join a Team and
 * Invite Members are plain links carrying data-create-team-opener,
 * data-join-team-opener and data-invite-opener, where focus goes back when
 * each dialog closes. Invite Members shows the team in its address, which
 * must be one of the user's; the others show the current team. Signed out,
 * Create Team and Join a Team still show, and their dialogs ask the user to
 * sign in first.
 *
 * Switching teams is the Team pill in the header. Signed out, or signed in
 * but not on a team yet, this is the demo team, whose roles nobody can
 * change and which nobody can be invited to; the notice above it says which
 * case it is. The Figma's Team-Specific Notifications rail isn't in any
 * story yet.
 */
export default async function TeamsScreen({
  teamId,
  creating = false,
  invite,
  join,
  joined,
}: {
  /** The team to show, for Invite Members. Otherwise the current team. */
  teamId?: string;
  /** /teams/new: Create a Team open over the screen. */
  creating?: boolean;
  /** /teams/[teamId]/invite: Invite Members open, `created` straight after Create Team. */
  invite?: { created: boolean };
  /** /teams/join: Join a Team open, with the invite link's code filled in. */
  join?: { code: string };
  /** /teams?joined=<team> or ?already=<team>, after joining that team with a code. */
  joined?: { kind: "joined" | "already"; teamId: string };
}) {
  const [{ isDemo, account, teamsFailed }, signedInName, chosen] = await Promise.all([
    getMemberships(),
    getSignedInName(),
    teamId ? getMembershipFor(teamId) : null,
  ]);
  // A team that isn't the user's is a 404, unless their teams just couldn't be loaded: then the
  // notice below says so, over the current (demo) team.
  if (teamId && !chosen && !teamsFailed) notFound();
  const user = chosen ?? (await getCurrentUser());
  // The demo teams are shared by everyone who isn't on a team, so they get no invite code.
  const [overview, teamInvite] = await Promise.all([
    loadTeamOverview(user),
    invite && !isDemo ? loadTeamInvite(user) : null,
  ]);
  const teamName = overview?.team.name ?? user.teamName;
  const role = overview?.me.role ?? user.role;
  const managing = overview !== null && !isDemo && canChangeRoles(role);
  // Admins and managers of a real team get Invite Members.
  const inviting = !isDemo && canInvite(role);
  const changeRoleOnTeam = changeRole.bind(null, user.teamId);
  const removeMemberFromTeam = removeMember.bind(null, user.teamId);
  // The last admin can't step down (set_member_role), so they get no control that could only fail.
  const admins = overview?.members.filter((member) => member.role === "admin").length ?? 0;
  const onlyAdmin = managing && role === "admin" && admins === 1;
  // Signed in before PB-18: the session has a name but no account ID, so teams need a fresh sign-in.
  const signInAgain = !account && signedInName !== null;

  // Signing in comes back to where it was asked for: Teams, Create a Team, or Join a Team with the code.
  const signIn = (next: string) => (
    <>
      <GoogleSignInButton label="Sign in with Google" next={next} shape="rounded-[8px] py-[10px]" />
      <MicrosoftSignInButton label="Sign in with Microsoft" next={next} shape="rounded-[8px] py-[10px]" />
    </>
  );

  let notice: string | null = null;
  if (teamsFailed) notice = "We couldn't load your teams, so you're seeing a demo team. Refresh the page to try again.";
  else if (isDemo && account) notice = "You're not on a team yet, so you're seeing a demo team. Create a team, or join one with a code.";
  else if (isDemo && signInAgain) notice = "You're viewing a demo team. Sign in again to create your own team or join one with a code.";
  else if (isDemo) notice = "You're viewing a demo team. Sign in to create your own team or join one with a code.";

  // joinTeam switched to the team joined. Only said while that team is on screen, so switching team
  // with the Team pill (which keeps the address) doesn't put the news on another team.
  const onJoinedTeam = !isDemo && joined?.teamId === user.teamId;
  let joinedNotice: string | null = null;
  if (onJoinedTeam && joined?.kind === "joined") joinedNotice = `You joined ${teamName} as ${aRole(role)}.`;
  else if (onJoinedTeam && joined?.kind === "already") joinedNotice = `You're already on ${teamName}.`;

  // What Invite Members shows: the code, or why there's none (no code was asked for on a demo team,
  // nor when the user's teams couldn't be loaded).
  let inviteShown: InviteShown = { ok: false, reason: teamsFailed ? "error" : "demo" };
  if (teamInvite?.ok) {
    inviteShown = {
      ok: true,
      code: teamInvite.invite.code,
      expiry: expiryLabel(teamInvite.invite.expiresAt, teamInvite.invite.timeZone),
    };
  } else if (teamInvite) inviteShown = { ok: false, reason: teamInvite.reason };

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="Teams" />

      <div className="flex flex-col gap-[5px]">
        <h1 className="text-[36px] leading-[44px] font-bold break-words text-ink">{teamName}</h1>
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

      {joinedNotice && (
        // data-team-joined: where focus goes when Join a Team closes on joining, so the news is read out.
        <p
          role="status"
          tabIndex={-1}
          data-team-joined
          className="rounded-[8px] bg-brand-subtle px-[14px] py-[10px] text-[13px] text-brand-strong focus:outline-none"
        >
          {joinedNotice}
        </p>
      )}

      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] bg-[#fbf0da] px-[14px] py-[10px]">
          <p role="status" className="text-[13px] text-[#6b4b0f]">
            {notice}
          </p>
          {/* data-team-sign-in: where focus goes when a signed-out dialog closes without an opener to go back to. */}
          {!account && (
            <div data-team-sign-in className="flex flex-wrap gap-[10px]">
              {signIn("/teams")}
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
                      {memberSubtitle(member) && (
                        <span className="text-[12px] text-ink-muted">{memberSubtitle(member)}</span>
                      )}
                    </span>
                  </span>
                  <span className={`rounded-[6px] px-[8px] py-[3px] text-[12px] font-medium ${BADGES[member.role]}`}>
                    {roleLabel(member.role)}
                  </span>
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
                  {managing && !member.isMe && (
                    <RemoveMemberButton
                      action={removeMemberFromTeam}
                      memberId={member.id}
                      name={member.displayName}
                      teamName={user.teamName}
                    />
                  )}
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

      {(canManageSchedule(role) || inviting || !teamsFailed) && (
        <div className="flex flex-wrap gap-[12px]">
          {canManageSchedule(role) && (
            <Link href={`/teams/${user.teamId}/schedule`} className={PRIMARY}>
              Open Schedule
            </Link>
          )}
          {inviting && (
            <Link href={`/teams/${user.teamId}/invite`} data-invite-opener className={SECONDARY}>
              Invite Members
            </Link>
          )}
          {!teamsFailed && (
            <>
              <Link href="/teams/new" data-create-team-opener className={SECONDARY}>
                Create Team
              </Link>
              <Link href="/teams/join" data-join-team-opener className={SECONDARY}>
                Join a Team
              </Link>
            </>
          )}
        </div>
      )}

      {creating && (
        <CreateTeamDialog
          signedIn={account !== null}
          signIn={account ? undefined : signIn("/teams/new")}
          signInMessage={
            signInAgain ? "Sign in again to create a team. You'll be its admin." : "Sign in to create a team. You'll be its admin."
          }
        />
      )}

      {invite && (
        <InviteDialog
          teamName={teamName}
          invite={inviteShown}
          created={invite.created && !isDemo}
          regenerate={regenerateInvite.bind(null, user.teamId)}
        />
      )}

      {join && (
        <JoinTeamDialog
          code={join.code}
          signedIn={account !== null}
          signIn={account ? undefined : signIn(joinPath(join.code))}
          signInMessage={signInAgain ? "Sign in again to join a team." : "Sign in to join a team."}
        />
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
