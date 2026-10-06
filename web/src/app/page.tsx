import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <div className="max-w-xl text-center">
        <p className="text-sm font-medium tracking-wide text-brand uppercase">
          Boolean Baddies · CECS 491B
        </p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Scheduling that works for teams who work shifts.
        </h1>
        <p className="mt-5 text-base text-muted-foreground">
          The marketing landing page is being built as part of PB-01. This
          placeholder confirms the design system is wired up.
        </p>
        <Link
          href="/design-system"
          className="mt-8 inline-block text-sm font-medium text-brand underline underline-offset-4 hover:text-brand-strong"
        >
          View design tokens
        </Link>
      </div>
    </main>
  );
}
