import Link from "next/link";

/** Figma node 337:94 — hairline above, as on every app screen. */
const LINKS = ["Help Center", "Privacy", "Terms", "Contact"];

export default function AppFooter() {
  return (
    <footer className="flex items-center justify-between border-t border-[#dce5df] pt-[16px] text-[12px] text-[#676e7c]">
      <p>© 2026 Schedaddle</p>
      <div className="flex items-center gap-[22px]">
        {LINKS.map((l) => (
          <Link key={l} href="#" className="hover:text-[#2f7d4f]">
            {l}
          </Link>
        ))}
      </div>
    </footer>
  );
}
