import Link from "next/link";
import { Fragment } from "react";
import { getDisplayUser } from "@/lib/auth/display-user";
import { CURRENT_USER } from "./navigation";

type Crumb = { label: string; href: string };

/**
 * Figma node 337:2 — breadcrumb left, team pill + user right, hairline under.
 * `trail` is the pages between Schedaddle and this one, e.g. Availability
 * on "Schedaddle / Availability / Results".
 */
export default async function AppHeader({ page, trail = [] }: { page: string; trail?: Crumb[] }) {
  const user = await getDisplayUser();

  return (
    <div className="flex items-center justify-between border-b border-[#dce5df] pb-[16px]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-[7px] text-[13px]">
        <span className="text-[#676e7c]">Schedaddle</span>
        {trail.map((crumb) => (
          <Fragment key={crumb.href}>
            <span className="text-[#676e7c]">/</span>
            <Link href={crumb.href} className="text-[#676e7c] hover:text-[#1a1d29]">
              {crumb.label}
            </Link>
          </Fragment>
        ))}
        <span className="text-[#676e7c]">/</span>
        <span aria-current="page" className="font-medium text-[#1a1d29]">
          {page}
        </span>
      </nav>

      <div className="flex items-center gap-[14px]">
        <span className="flex items-center gap-[6px] rounded-[999px] bg-[#f4f8f5] px-[11px] py-[5px] text-[12px]">
          <span className="text-[#676e7c]">Team</span>
          <span className="font-medium text-[#1a1d29]">{CURRENT_USER.team}</span>
        </span>
        <span className="flex items-center gap-[9px]">
          <span className="flex size-[30px] items-center justify-center rounded-[999px] bg-[#2f7d4f] text-[11px] font-semibold text-white">
            {user.initials}
          </span>
          <span className="text-[13px] font-medium text-[#1a1d29]">{user.name}</span>
        </span>
      </div>
    </div>
  );
}
