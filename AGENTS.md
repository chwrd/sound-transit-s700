<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project Knowledge Routing (`ignore/`, local/gitignored)

Read only what the task needs (if present locally):

| When | Read |
|---|---|
| First orienting in this repo, guardrails, or verification commands | `ignore/README.md` |
| Changing file layout, types, API routes, simulator state, or grid/bezel layout | `ignore/architecture.md` |
| Changing any LED/LCD/door/platform display visuals or behavior | `ignore/hardware-displays.md` |
| Changing station data, `stationCode`, termini, shared trunk, or GTFS mapping | `ignore/stations-and-codes.md` |
| Checking original source URLs, credits, or full inspection history | `ignore/reference/SOURCES.md`, `ignore/reference/NOTES.md` |
