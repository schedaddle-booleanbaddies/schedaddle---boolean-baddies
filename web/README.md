# Schedaddle — web

Next.js application for Schedaddle. See the [repository README](../README.md) for
team, sprint roadmap and workflow.

## Running locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Environment variables go in `.env.local`; copy `.env.example` once it lands with PB-01.

## Design system

Brand tokens live in `src/app/globals.css` and mirror the Figma design system. **Use the
tokens, never literal colours** — `bg-brand`, `text-muted-foreground`, `border-border`.
A change in Figma should be a one-line change in that file.

`/design-system` renders the full palette, availability slot states, density ramp, type
scale and components. Check a new screen against it before opening a PR.

Two tokens exist for specific stories:

- **`slot-marked` / `slot-empty`** — the availability grid (PB-10, PB-11)
- **`heat-1` … `heat-5`** — the group availability heat map (PB-03). One hue across five
  steps, never red-to-green: hue alone is unreadable for colourblind users, so density is
  carried by lightness. Always pair the colour with a number.

## Components

`src/components/ui/` is [shadcn/ui](https://ui.shadcn.com) on Radix primitives — they carry
keyboard navigation and screen-reader semantics, which is most of what PB-11 and PB-25 need.
Add more with `npx shadcn@latest add <name>`. Don't hand-roll a control that exists there.

## Conventions

- Branch per issue, named after the backlog ID: `PB-10-drag-select-availability`
- Commit subjects start with the ID: `PB-10: store dragged range as time ranges`
- Business logic in `src/lib/<module>/`, not in route handlers
- All instants stored as UTC `timestamptz`
