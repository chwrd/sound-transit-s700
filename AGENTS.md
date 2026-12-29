<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Display Sizing Invariant

The rendered pixel size and aspect ratio of every passenger-facing display bezel/viewport MUST NEVER change during state or content updates (`IN_TRANSIT_TO` / `EXIT` / `Please Hold On`, long station names, alerts, live updates) or UI toggles:

- **`ScreenBezel`** fits each screen strictly to its container's inner content box (`padding` subtracted) at its locked `aspectRatio`. Keep every screen component full-bleed (`h-full w-full overflow-hidden`) with internal percentage/container-query (`cqw`/`cqh`) sizing only.
- **`DebugDrawer`** overlays the right edge (`absolute top-0 right-0 bottom-0 z-30`) rather than acting as a flex sibling, so opening/closing it never shrinks `<main>` or resizes displays.
- **Optional `PlatformPimsBoard`** renders in its own section (`#platform-pims`) below the `h-dvh` onboard display stage so toggling it never compresses onboard displays.
- **Live-mode error banners** stay `absolute` overlays above the stage.

## Project Knowledge Routing (`ignore/`, local/gitignored)

Read only what the task needs (if present locally):

| When | Read |
|---|---|
| First orienting in this repo, guardrails, or verification commands | `ignore/README.md` |
| Changing file layout, types, API routes, simulator state, or grid/bezel layout | `ignore/architecture.md` |
| Changing any LED/LCD/door/platform display visuals or behavior | `ignore/hardware-displays.md` |
| Changing station data, `stationCode`, termini, shared trunk, or GTFS mapping | `ignore/stations-and-codes.md` |
| Checking original source URLs, credits, or full inspection history | `ignore/reference/SOURCES.md`, `ignore/reference/NOTES.md` |
