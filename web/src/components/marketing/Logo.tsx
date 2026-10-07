import { LogoMark } from "./icons";

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand">
        <LogoMark className="size-4" />
      </span>
      <span className="text-lg font-semibold tracking-tight text-brand">
        Schedaddle
      </span>
    </span>
  );
}
