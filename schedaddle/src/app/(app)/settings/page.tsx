import type { Metadata } from "next";
import Image from "next/image";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import TeamDefaultsForm from "@/components/settings/TeamDefaultsForm";
import { getSignedInAccount } from "@/lib/auth/account";
import { getCurrentUser } from "@/lib/auth/current-user";
import { initialsOf, roleLabel } from "@/lib/teams/roles";
import { timeZoneOptions } from "@/lib/teams/team-defaults";
import { loadTeamDefaults } from "@/lib/teams/team-defaults-data";
import { saveTeamDefaults } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const SECTION =
  "flex flex-col gap-[18px] rounded-[12px] bg-[#f4f8f5] px-[28px] py-[26px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";
const ROW = "flex items-center gap-[16px] border-t border-[#dce5df] pt-[14px]";
const INPUT =
  "w-full cursor-not-allowed rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[12px] text-[14px] text-[#5e6471]";
const QUIET_BUTTON =
  "shrink-0 cursor-not-allowed rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[9px] text-[13px] font-medium text-[#5e6471]";
const GREEN_BUTTON =
  "shrink-0 cursor-not-allowed rounded-[8px] bg-[#2f7d4f] px-[16px] py-[9px] text-[13px] font-medium text-white opacity-60";
const DANGER_BUTTON =
  "shrink-0 cursor-not-allowed rounded-[8px] border border-[#e36a6a] bg-white px-[16px] py-[9px] text-[13px] font-medium text-[#aa3c3c] opacity-60";

/** Marks a section the backlog hasn't built yet, so its controls read as disabled, not broken. */
function ComingSoon() {
  return (
    <span className="rounded-full bg-[#edf2ef] px-[9px] py-[3px] text-[11px] font-medium text-[#55635a]">
      Coming soon
    </span>
  );
}

function SectionHead({ title, description, soon = false }: { title: string; description?: string; soon?: boolean }) {
  return (
    <div className="flex flex-col gap-[4px]">
      <div className="flex items-center gap-[9px]">
        <h2 className="text-[19px] font-semibold text-[#1a1d29]">{title}</h2>
        {soon && <ComingSoon />}
      </div>
      {description && <p className="text-[13px] text-[#5e6471]">{description}</p>}
    </div>
  );
}

/** The Figma's switch, shown in its state but not changeable yet. */
function Toggle({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      role="switch"
      aria-checked={on}
      aria-disabled="true"
      aria-label={label}
      className={`flex h-[24px] w-[42px] shrink-0 cursor-not-allowed items-center rounded-[12px] px-[3px] opacity-60 ${
        on ? "justify-end bg-[#2f7d4f]" : "justify-start bg-[#dce5df]"
      }`}
    >
      <span className="size-[18px] rounded-full bg-white" />
    </span>
  );
}

function Meta({ title, description, badge }: { title: string; description: string; badge?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
      <div className="flex items-center gap-[9px]">
        <p className="text-[15px] font-medium text-[#1a1d29]">{title}</p>
        {badge}
      </div>
      <p className="text-[13px] text-[#5e6471]">{description}</p>
    </div>
  );
}

const NOTIFICATIONS = [
  { title: "Schedule Changes", description: "A shift you are on was added, moved or removed.", on: true },
  { title: "Availability Requests", description: "Someone asks you to fill in a poll.", on: true },
  { title: "Shift Swap Requests", description: "A teammate proposes a swap, or a manager responds.", on: true },
  { title: "New Announcements", description: "Anyone posts to a team you belong to.", on: false },
];

const INTEGRATIONS = [
  { title: "Google Calendar", description: "Connect from the Dashboard or My Week.", logo: "/figma/integration-gcal.svg" },
  { title: "Outlook Calendar", description: "Sync shifts to your Microsoft 365 calendar.", logo: "/figma/integration-outlook.svg" },
  { title: "Zoom", description: "Attach a meeting link to scheduled events.", logo: "/figma/integration-zoom.svg" },
];

/**
 * Settings (Figma 372:2).
 *
 * Team Defaults is PB-24 and works: admins and managers set the team's time
 * zone, week start and default shift length, and new polls and schedules
 * use them. The other sections are drawn from the Figma so the page is
 * complete, but their stories aren't built yet, so they're disabled and
 * marked "Coming soon".
 */
export default async function SettingsPage() {
  const user = await getCurrentUser();
  const [teamDefaults, account] = await Promise.all([loadTeamDefaults(user), getSignedInAccount()]);
  // Signed in but not on a team yet: the app borrows the demo user's team so
  // the screens still work, but the profile is still the account's own.
  const ownName = user.isDemo && account ? (account.name ?? account.email ?? user.name) : user.name;
  const initials = ownName === user.name ? user.initials : initialsOf(ownName);
  const teamLine =
    user.isDemo && account
      ? `Not on a team yet · Viewing the ${user.teamName} demo`
      : [user.title ?? roleLabel(user.role), user.teamName].join(" · ");
  const [firstName, ...rest] = ownName.split(/\s+/);

  return (
    <div className="flex min-h-screen flex-col gap-[28px] px-[24px] py-[32px] lg:px-[56px] lg:py-[48px]">
      <AppHeader page="Settings" />

      <div className="flex flex-col gap-[6px]">
        <h1 className="text-[36px] leading-[44px] font-semibold text-[#1a1d29]">Settings</h1>
        <p className="text-[15px] text-[#5e6471]">Manage your profile, notifications and connected apps.</p>
      </div>

      <section className={SECTION}>
        <SectionHead title="Profile" soon />
        <div className="flex flex-wrap items-center gap-[18px]">
          <span
            aria-hidden="true"
            className="flex size-[32px] items-center justify-center rounded-full bg-[#2f7d4f] text-[12px] font-semibold text-white"
          >
            {initials}
          </span>
          <div className="flex flex-col gap-[3px]">
            <p className="text-[17px] font-semibold text-[#1a1d29]">{ownName}</p>
            <p className="text-[14px] text-[#5e6471]">{teamLine}</p>
          </div>
          <span className="flex-1" />
          <button type="button" disabled className={QUIET_BUTTON}>
            Change Photo
          </button>
        </div>
        <div className="flex flex-col gap-[16px] md:flex-row">
          {[
            { label: "First Name", value: firstName },
            { label: "Last Name", value: rest.join(" ") },
            { label: "Email", value: account?.email ?? "" },
          ].map((item) => (
            <label key={item.label} className="flex min-w-0 flex-1 flex-col gap-[7px]">
              <span className="text-[13px] font-medium text-[#1a1d29]">{item.label}</span>
              <input disabled value={item.value} placeholder="—" className={INPUT} />
            </label>
          ))}
        </div>
      </section>

      <section className={SECTION}>
        <SectionHead title="Notifications" description="Choose what Schedaddle tells you about, and where." soon />
        {NOTIFICATIONS.map((item) => (
          <div key={item.title} className={ROW}>
            <Meta title={item.title} description={item.description} />
            <Toggle on={item.on} label={item.title} />
          </div>
        ))}
      </section>

      <section className={SECTION}>
        <SectionHead
          title="Integrations"
          description="Push confirmed shifts and meetings into the tools you already use."
          soon
        />
        {INTEGRATIONS.map((item) => (
          <div key={item.title} className={`${ROW} gap-[14px]`}>
            <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[9px] border border-[#dce5df] bg-white">
              <Image src={item.logo} alt="" width={22} height={22} />
            </span>
            <Meta title={item.title} description={item.description} />
            <button type="button" disabled className={GREEN_BUTTON}>
              Connect
            </button>
          </div>
        ))}
      </section>

      {teamDefaults ? (
        <TeamDefaultsForm
          // Remount when the team changes, so its own values show.
          key={user.teamId}
          teamName={teamDefaults.teamName}
          initial={teamDefaults.defaults}
          zones={timeZoneOptions(teamDefaults.defaults.timeZone)}
          canEdit={teamDefaults.canEdit && !user.isDemo}
          readOnlyNote={user.isDemo ? "This is a shared demo team. Sign in to set your own team's defaults." : undefined}
          action={saveTeamDefaults.bind(null, user.teamId)}
        />
      ) : (
        <section role="alert" className={SECTION}>
          <SectionHead title="Team Defaults" />
          <p className="text-[14px] text-[#5e6471]">
            Your team&apos;s defaults couldn&apos;t be loaded. Refresh to try again. If it keeps happening, the
            database may be missing migration 021.
          </p>
        </section>
      )}

      <section className={SECTION}>
        <SectionHead title="Security" description="Protect your account and the schedules your team depends on." soon />
        <div className={ROW}>
          <Meta
            title="Two-factor authentication"
            description="Ask for a 6-digit code from an authenticator app whenever you sign in on a new device."
            badge={
              <span className="rounded-full bg-[#fae3e3] px-[9px] py-[3px] text-[11px] font-medium text-[#9c3a37]">
                Off
              </span>
            }
          />
          <button type="button" disabled className={GREEN_BUTTON}>
            Set Up
          </button>
        </div>
        <div className={ROW}>
          <Meta
            title="Login alerts"
            description="Email me when someone signs in from a device or location I have not used before."
          />
          <Toggle on label="Login alerts" />
        </div>
        <div className={ROW}>
          <Meta
            title="Lock account after failed sign-ins"
            description="Temporarily lock the account and email a reset link. Protects against someone guessing a password."
          />
          <span className="shrink-0 cursor-not-allowed rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[10px] text-[13px] text-[#5e6471]">
            After 5 attempts
          </span>
        </div>
        <div className={ROW}>
          <Meta
            title="Sign in with Google or Microsoft"
            description="Schedaddle doesn't keep passwords. Your Google or Microsoft account protects your sign-in."
          />
        </div>
      </section>

      <section className="flex flex-col gap-[18px] rounded-[12px] border border-[#dce5df] bg-[#f9faf9] px-[28px] py-[26px]">
        <SectionHead
          title="Account Actions"
          description="Leaving a team or closing your account cannot be undone."
          soon
        />
        <div className={ROW}>
          <Meta
            title={`Leave ${user.teamName}`}
            description="You will lose access to this team’s schedule and announcements."
          />
          <button type="button" disabled className={DANGER_BUTTON}>
            Leave Team
          </button>
        </div>
        <div className={ROW}>
          <Meta title="Delete Account" description="Permanently removes your profile, availability and history." />
          <button type="button" disabled className={DANGER_BUTTON}>
            Delete Account
          </button>
        </div>
      </section>

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
