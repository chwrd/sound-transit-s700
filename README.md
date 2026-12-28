# Sound Transit Link Light Rail Display Mockup

Fleet-accurate Sound Transit Link passenger information display simulator covering **Series 2 (Siemens S700)**, **Series 1 (Kinkisharyo)**, and an optional station **Platform PIMS** board for the **1 Line** and **2 Line**.

Built with Next.js 16 (App Router, Turbopack, Cache Components, Partial Prefetching), React 19, Tailwind CSS v4, and TypeScript.

## Fleet Views & Displays

Switch between fleet families and display suites in the toolbar (or click any bezel to open an expandable lightbox view; press `Esc` to close):

### Series 2 — Siemens S700 (`PIMS` / `Classic`)
- **Overhead LCD (`36:9`):** `PIMS` (jelly-bean 3-stop) or `Classic` (4-stop)
- **Interior Side-Wall LED (`96:14`)** and **Side Exterior LED (`128:16`)**
- **Front Exterior LED (`144:24`)** with leading (amber) / trailing (red) cab marker bars
- **Run # LED (`24:12`, 3-digit)** and **Door Jamb LEDs (`4:3`, blue closed / flashing green opening / green open / flashing red closing)**

### Series 1 — Kinkisharyo (`Original` / `E-Suite`)
- **Original:** Monochrome amber Front (`128:16`), 2-digit Run # (`18:12`), Side (`128:16`), and Interior (`112:14`) LEDs (no overhead LCD or door LED bars)
- **E-Suite (refurbished):** 4-stop Overhead LCD (`36:9`, with exit-side gray panel), title-case Interior LED (`128:16`), RGB-bullet Side (`128:16`) and Front (`144:20`) LEDs, 3-digit Run # (`24:12`), and 3-bar Door LEDs (`4:3`, blue closed / flashing blue opening / green open / flashing red closing — closing color unverified)

### Platform PIMS (optional toggle)
- **Station Platform PIMS (`32:9`):** Overhead arrival board with configurable alert severity (`info`, `warning`, `emergency`) and custom alert text in Sim mode.

## Modes

- **Sim Mode (default):** Runs locally with seeded Link 1 Line (`034`, `005`, `054`) and 2 Line (`036`, `053`, `065`) trains and no API key required. Stops automatically cycle doors through `opening → open → closing → closed`. The collapsible **Debug** drawer exposes playback/speed, stop scrub, direction toggle, phase override, delay offset, Run #, cab markers (S700 only), LED bloom, door state/side (when equipped), and platform alerts.
- **Live Mode:** Polls server-side API routes every 12 seconds for OneBusAway Puget Sound telemetry and Sound Transit GTFS-RT alerts, auto-selecting Series 1 (`100–199`) or Series 2 (`200–399`) from vehicle IDs when inferable.

## Getting Started

Install dependencies and start the dev server with `pnpm`:

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Start the Next.js development server |
| `pnpm build` | Create an optimized production build |
| `pnpm start` | Start the production server |
| `pnpm lint` | Run ESLint |
| `pnpm typecheck` | Run TypeScript typechecking |
| `pnpm test` | Run the Vitest suite once |
| `pnpm test:watch` | Run Vitest in watch mode |
| `node --experimental-strip-types scripts/sync-gtfs.ts` | Refresh generated GTFS route and stop JSON files (Node 22.6+, zero external deps) |

## Environment Variables (Live Mode)

Configure these in `.env.local` or your deployment environment:

| Variable | Required | Description |
|---|---|---|
| `OBA_API_KEY` | For live train endpoints | Server-only OneBusAway Puget Sound API key |
| `OBA_BASE_URL` | No | Optional override (defaults to `https://api.pugetsound.onebusaway.org`) |

`GET /api/alerts` fetches the public Sound Transit GTFS-RT alerts feed and does not require `OBA_API_KEY`.

## API Routes

All API routes are dynamic (`connection()`) and return `Cache-Control: s-maxage=10, stale-while-revalidate=20`.

- `GET /api/trains?line=1|2` — Live train snapshots normalized from OneBusAway with line alerts (`503` if `OBA_API_KEY` is unset, `502` on upstream failure).
- `GET /api/train/[id]` — Live snapshot for a single train by snapshot ID, vehicle ID, or trip ID (`404` if not found, `503` if key missing, `502` on upstream error).
- `GET /api/alerts` — Parsed Sound Transit GTFS-RT service alerts (`502` on upstream error).

## Project Structure

```text
scripts/
  sync-gtfs.ts                      # Zero-dep Sound Transit rail GTFS sync script
src/
  app/
    api/
      alerts/route.ts               # GTFS-RT service alerts endpoint
      trains/route.ts               # Live fleet endpoint
      train/[id]/route.ts           # Live single-train endpoint
    globals.css                     # Theme tokens, scrollbar, and utility styles
    layout.tsx                      # Root layout, Geist fonts, metadata
    page.tsx                        # Toolbar, fleet-strict display grids, Sim/Live wiring
  components/
    DebugDrawer.tsx                 # Collapsible fleet-scoped Debug sidebar
    ScreenBezel.tsx                 # Aspect-locked bezel with lightbox modal
    screens/
      platform/PlatformPimsBoard.tsx
      series-1/                     # Original & E-Suite LED/LCD/door screens
      series-2/                     # S700 PIMS & Classic LED/LCD/door screens
      shared/                       # LedMatrixCanvas, ledFont, LineBullet
  data/
    generated/routes.json           # Link 1 & 2 Line route definitions
    generated/stops.json            # Ordered station coordinates and sequences
    stationMeta.json                # Short names, codes, door sides, airport & transfer metadata
  hooks/
    useLiveTrain.ts                 # Live polling hook + vehicle-series inference
    useSimulatedTrain.ts            # Local simulation engine and hardware overrides
  lib/
    oba.ts                          # OneBusAway & GTFS-RT fetching/normalization
    types.ts                        # Shared TypeScript types & vehicle-series helper
```

## Notes

- Generated route data covers **39 total stops** across the **1 Line** (27 stops: Federal Way Downtown – Lynnwood City Center) and **2 Line** (26 stops: Downtown Redmond – Lynnwood City Center), including **14 shared spine stops** (with Pinehurst infill at NE 130th St).
- Automated tests live in `tests/` and run with Vitest (`pnpm test`), covering pure helpers/data integrity, API routes, hooks, and `ScreenBezel`.
