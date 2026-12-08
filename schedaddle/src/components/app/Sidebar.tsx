"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { DisplayUser } from "@/lib/auth/display-user";
import { NAV_ITEMS } from "./navigation";

/** Figma node 6:3 — 240 wide, bg #e9f3ec, px-20 py-32, gap-5. */
export default function Sidebar({ user, roleLine }: { user: DisplayUser; roleLine: string }) {
  const pathname = usePathname();

  return (
    <aside className="flex w-[240px] shrink-0 flex-col gap-[5px] bg-[#e9f3ec] px-[20px] py-[32px]">
      <Link href="/dashboard" aria-label="Schedaddle dashboard" className="flex w-full items-center gap-[10px]">
        <Image
          src="/figma/logo-mark.png"
          alt=""
          width={30}
          height={30}
          className="size-[30px] rounded-[7px] object-contain"
        />
        <span className="text-[18px] leading-[28px] font-semibold tracking-[-0.3px] text-[#2a7047]">
          Schedaddle
        </span>
      </Link>

      {/* Search is presentational — ⌘K palette is not in the backlog yet. */}
      <button
        type="button"
        className="mt-[5px] flex w-full items-center justify-between rounded-[10px] border border-[#dce5df] bg-white py-[10px] pr-[10px] pl-[12px]"
      >
        <span className="flex items-center gap-[9px]">
          <Image src="/figma/icon-search.svg" alt="" width={16} height={16} className="size-[16px]" />
          <span className="text-[14px] text-[#5e6471]">Search</span>
        </span>
        <span className="rounded-[5px] bg-[#f1f4f2] px-[6px] py-[3px] text-[11px] font-medium text-[#5e6471]">
          ⌘K
        </span>
      </button>

      <div className="h-[32px]" />

      <nav aria-label="Main" className="flex flex-col gap-[5px]">
        {NAV_ITEMS.map((item) => {
          // Sub-pages count too, so /teams/.../schedule highlights Teams.
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex w-full items-center gap-[12px] rounded-[12px] px-[16px] py-[12px] text-[16px] leading-[24px] ${
                active ? "bg-[#2f7d4f] text-white" : "text-[#1a1d29] hover:bg-[#dfeee5]"
              }`}
            >
              <Image
                src={item.icon}
                alt=""
                width={20}
                height={20}
                className={`size-[20px] ${active ? "brightness-0 invert" : ""}`}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <Link
        href="/help"
        className="flex w-full items-center gap-[12px] rounded-[12px] px-[16px] py-[12px] text-[16px] leading-[24px] text-[#1a1d29] hover:bg-[#dfeee5]"
      >
        <Image src="/figma/nav-help.svg" alt="" width={20} height={20} className="size-[20px]" />
        Help / Info
      </Link>

      <div className="flex w-full items-center gap-[10px] rounded-[12px] bg-[#f4f8f5] px-[12px] py-[10px]">
        <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[999px] bg-[#2f7d4f] text-[11px] font-semibold text-white">
          {user.initials}
        </span>
        <span className="flex flex-col gap-px">
          <span className="text-[13px] font-medium text-[#1a1d29]">{user.name}</span>
          <span className="text-[11px] text-[#5e6471]">{roleLine}</span>
        </span>
      </div>
    </aside>
  );
}
