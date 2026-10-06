import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = { title: "Design tokens" };

const brand = [
  ["Brand", "--brand", "#2F7D4F"],
  ["Brand strong", "--brand-strong", "#24603C"],
  ["Brand subtle", "--brand-subtle", "#E7F1EB"],
  ["Foreground", "--foreground", "#1A1D29"],
  ["Muted foreground", "--muted-foreground", "#676E7C"],
  ["Border", "--border", "#DCE5DF"],
  ["Muted", "--muted", "#F8FAF8"],
  ["Secondary", "--secondary", "#F4F8F5"],
];

const heat = ["--heat-1", "--heat-2", "--heat-3", "--heat-4", "--heat-5"];

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-border py-10">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {note && (
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{note}</p>
      )}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function DesignSystem() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-16">
      <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
        Schedaddle
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">
        Design tokens
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
        Mirrors the Figma design system. Use these tokens rather than literal
        colours, so a change in Figma is a one-line change here. Every token is
        available as a Tailwind utility, for example{" "}
        <code className="font-mono text-xs">bg-brand</code> or{" "}
        <code className="font-mono text-xs">text-muted-foreground</code>.
      </p>

      <Section title="Palette">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {brand.map(([name, token, hex]) => (
            <div key={token}>
              <div
                className="h-16 w-full rounded-md border border-border"
                style={{ background: `var(${token})` }}
              />
              <p className="mt-2 text-sm font-medium">{name}</p>
              <p className="font-mono text-xs text-muted-foreground">{hex}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Availability slots"
        note="Used by the availability grid (PB-10, PB-11). A marked slot is a green fill with a darker green border; an empty slot is white with a light border."
      >
        <div className="flex gap-6">
          <div className="text-center">
            <div className="h-12 w-20 rounded-sm border-2 border-slot-marked-border bg-slot-marked" />
            <p className="mt-2 text-xs text-muted-foreground">Marked</p>
          </div>
          <div className="text-center">
            <div className="h-12 w-20 rounded-sm border border-slot-empty-border bg-slot-empty" />
            <p className="mt-2 text-xs text-muted-foreground">Empty</p>
          </div>
        </div>
      </Section>

      <Section
        title="Group availability density"
        note="One hue across five steps for the heat map (PB-03). Never a red-to-green scale: hue alone is unreadable for colourblind users, so density is carried by lightness. Always pair the colour with a number."
      >
        <div className="flex items-end gap-2">
          {heat.map((token, i) => (
            <div key={token} className="text-center">
              <div
                className="h-12 w-16 rounded-sm border border-border"
                style={{ background: `var(${token})` }}
              />
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                {i + 1}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type scale" note="Inter for text, JetBrains Mono for data and identifiers.">
        <div className="space-y-3">
          <p className="text-4xl font-semibold tracking-tight">
            Find a time that works for everyone
          </p>
          <p className="text-2xl font-semibold tracking-tight">Section heading</p>
          <p className="text-base">
            Body copy. Drag across a week grid to mark when you are free, share
            one link, and watch the best slots surface on their own.
          </p>
          <p className="text-sm text-muted-foreground">
            Secondary copy and helper text.
          </p>
          <p className="font-mono text-sm">PB-10 · 2026-10-21 · 09:00–17:00</p>
        </div>
      </Section>

      <Section title="Components">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Create &amp; copy link</Button>
            <Button variant="secondary">Add manually</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="destructive">Leave team</Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge>Free</Badge>
            <Badge variant="secondary">Teams</Badge>
            <Badge variant="outline">Pending</Badge>
          </div>

          <div className="max-w-sm space-y-2">
            <Label htmlFor="demo-name">Your name</Label>
            <Input id="demo-name" placeholder="Enter your name" />
            <p className="text-xs text-muted-foreground">
              No account needed to start.
            </p>
          </div>

          <Card className="max-w-sm">
            <CardHeader>
              <CardTitle>Availability polls</CardTitle>
              <CardDescription>
                Send a poll to a team, see who has replied, close it on a
                deadline.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              18 hours marked across 4 people.
            </CardContent>
          </Card>
        </div>
      </Section>
    </main>
  );
}
