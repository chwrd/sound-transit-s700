# Sound Transit Link Light Rail Display Mockup

Fleet-accurate Sound Transit Link passenger information display simulator covering **Series 2 (Siemens S700)**, **Series 1 (Kinkisharyo)**, and an optional station **Platform PIMS** board for the **1 Line** and **2 Line**.

**Live Application:** [https://stdisplay.vercel.app](https://stdisplay.vercel.app)

Built with Next.js 16 (App Router, Turbopack, Cache Components, Partial Prefetching), React 19, Tailwind CSS v4, and TypeScript.

This is a best-effort recreation built from online videos, photos, and my own in-person observations—no official specs from Sound Transit were used.

## Fleet Views & Displays

Switch between fleet families and display suites in the toolbar (or click any bezel to open an expandable lightbox view; press `Esc` to close):

### Series 2 — Siemens S700 (`PIMS` / `Classic`)
- **Overhead LCD (`16:3` ≈ `5.33:1`):** `PIMS` (jelly-bean 3-stop with symmetric `26% | 48% | 26%` strip, fixed `23%` left green `EXIT ←/→` overlay, and `23%` right yellow `Please Hold On` overlay shown 3s after door close / `EXIT` clears for 5s) or `Classic` (4-stop)
- **Interior Side-Wall LED (`112:16`, `7:1` matrix, 1-bit monochrome amber)** and **Side Exterior LED (`96:14`)**
- **Front Exterior LED (`73:10`)** with leading (amber) / trailing (red) cab marker bars (`112×16` matrix + outer marker bars)
- **Run # LED (`21:11`, 3-digit)** and **Door Jamb LEDs (`4:3`, blue closed / `~2.0 Hz` hard-blinking green opening / green open / `~2.0 Hz` hard-blinking red closing)**

### Series 1 — Kinkisharyo (`Original` / `Refurbish`)
- **Original:** Monochrome amber Front (`104:14`), 2-digit Run # (`16:11`), Side (`96:14`), and Interior (`112:14`) LEDs (no overhead LCD or door LED bars)
- **Refurbish (E-Suite):** 4-stop Overhead LCD (`36:9`, with exit-side gray panel), title-case Interior LED (`112:16`), RGB-bullet Side (`104:16`) and Front (`112:16`) LEDs, 3-digit Run # (`23:11`), and 3-bar Door LEDs (`4:3`, blue closed / `1.0 Hz` hard-blinking blue opening / green open / `1.0 Hz` hard-blinking red closing — closing color unverified)

### Platform PIMS (optional toggle)
- **Station Platform PIMS (`32:9`):** Overhead arrival board rendered in its own `#platform-pims` band below the `h-dvh` onboard stage (so toggling it never resizes onboard displays), with configurable alert severity (`info`, `warning`, `emergency`) and custom alert text in Sim mode.

### GTFS Data & Telemetry Inspector (scroll down)
- Below the display stage, scroll down (or click the slim bottom **`GTFS Data ↓`** bar) to inspect static GTFS tables (`40_gtfs.zip`, `39` stations, `193` child stop aliases), active train telemetry synced to the selected Live or Sim train (including **GPS-delta estimated mph** when Sound Transit omits `position.speed`), a scrollable full-line **Upcoming Stops & Trip Updates** timeline (using real `trip_updates.pb` timestamps with GTFS median inter-station travel times for missing timestamps, unmatched fallbacks, and Sim mode), filtered `alerts_pb.json` alerts, active live fleet rows, and copyable raw JSON.

## Modes

- **Live Mode (default):** Polls `/api/trains` every 6 seconds (pausing automatically while the tab is hidden) for keyless Sound Transit GTFS-RT protobuf telemetry (`vehicle_positions.pb` and `trip_updates.pb`) and service alerts (`alerts_pb.json`), shows each train's current/last station in the train selector, estimates live speed (`~mph`) from consecutive GPS coordinates (since Sound Transit omits `position.speed`), and auto-selects Series 1 (`100–199`) or Series 2 (`200–399`) from vehicle/car IDs when inferable.
- **Sim Mode:** Runs locally with **14 seeded trains** — 7 on the **1 Line** (`034`, `005`, `054`, `012`, `041`, `019`, `027`) and 7 on the **2 Line** (`036`, `053`, `065`, `042`, `058`, `049`, `071`), including S700 and S1 Refurbish cars (`110`, `113`), termini, SeaTac Airport, and side/island platforms — with no API key required. Stops automatically cycle doors through `opening → open → closing → closed`. The overlay **Debug** drawer (right edge, never shrinks displays) exposes train selection, playback/speed, stop scrub, direction toggle, phase override, delay offset, Run #, cab markers (S2 & S1 Refurbish), LED bloom, door state/side (when equipped), and platform alerts.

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
| `node --experimental-strip-types scripts/sync-gtfs.ts` | Refresh generated GTFS route, stop, and lookup JSON files (Node 22.6+, zero external deps) |

## Live Mode Data Feeds

Live Mode reads Sound Transit's public GTFS-Realtime feeds directly on the server — no API key or environment variables are required:

- Vehicle positions: `https://feeds.soundtransit.org/vehicle_positions.pb`
- Trip updates: `https://feeds.soundtransit.org/trip_updates.pb`
- Service alerts: `https://s3.amazonaws.com/st-service-alerts-prod/alerts_pb.json`

## API Routes

All API routes are dynamic (`connection()`) and return `Cache-Control: s-maxage=4, stale-while-revalidate=6`.

- `GET /api/trains?line=1|2` — Live train snapshots normalized from Sound Transit GTFS-RT `vehicle_positions.pb` and `trip_updates.pb` with line alerts (`502` on upstream failure).
- `GET /api/train/[id]` — Live snapshot for a single train by snapshot ID, vehicle/car ID, or trip ID (`404` if not found, `502` on upstream error).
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
    layout.tsx                      # Root layout, fonts, metadata & viewport
    page.tsx                        # Responsive toolbar, fleet-strict display grids, Sim/Live wiring
  components/
    DebugDrawer.tsx                 # Overlay fleet-scoped Debug sidebar (Sim mode)
    GtfsDataPanel.tsx               # Scroll-down GTFS & live telemetry inspector
    gtfs/                           # Split inspector cards, timeline, alerts & explorer tabs
    ScreenBezel.tsx                 # Aspect-locked bezel (padding-subtracted) + lightbox modal
    screens/
      platform/PlatformPimsBoard.tsx
      series-1/                     # Original & Refurbish (E-Suite) LED/LCD/door screens
      series-2/                     # S700 PIMS & Classic LED/LCD/door screens
      shared/                       # LedMatrixCanvas, ledFont, LineBullet
  data/
    generated/gtfsLookup.json       # Child-to-parent stop aliases & route direction map
    generated/routes.json           # Link 1 & 2 Line route definitions & median segment travel times
    generated/stops.json            # Ordered station coordinates and sequences
    stationMeta.json                # Short names, codes, door sides, airport & transfer metadata
  hooks/
    useLiveTrain.ts                 # Live polling hook, GPS speed tracker & fleet inference
    useSimulatedTrain.ts            # Local simulation engine and hardware overrides
  lib/
    gtfsRt.ts                       # GTFS-RT protobuf & alerts fetching/normalization
    speed.ts                        # Pure Haversine GPS speed estimator & SpeedTracker
    types.ts                        # Shared TypeScript types & vehicle-series helper
```

## Color Palette

Core line and UI colors follow Sound Transit's published brand/GTFS palette, while un-published backlit LCD overlay colors are linearized white-balance estimates from video frames:

| Element | Hex | Source |
|---|---|---|
| **1 Line (`Line Green`)** | `#28813f` *(icon alt `#3dae2b` / PMS 361 C)* | Official Sound Transit / GTFS `routes.txt` |
| **2 Line (`Line Blue`)** | `#007cad` *(icon alt `#00a0df` / PMS 299 C)* | Official Sound Transit / GTFS `routes.txt` |
| **Service Alert Yellow (`Hi-Lite Yellow`)** | `#ffb819` *(PMS 1235 C)* | Official Sound Transit |
| **Amber LED Primary (`Line Yellow`)** | `#f5a623` | Official Sound Transit |
| **Dark Charcoal / Neutral Base** | `#333333` / `#f5f5f5` | Official Sound Transit |
| **S700 PIMS `EXIT` Overlay** | `#0d7b42` | Ratio-derived from `9DIyS097BnQ` linear `EXIT / 1L` × `#28813f` *(unverified vs. vendor stylesheet)* |
| **S700 PIMS Header / `Please Hold On`** | `#1f2833` / `#faea91` | Video-calibrated estimates *(unverified vs. vendor stylesheet)* |

## Notes

- Generated route data covers **39 total stops** across the **1 Line** (27 stops: Federal Way Downtown – Lynnwood City Center) and **2 Line** (26 stops: Downtown Redmond – Lynnwood City Center), including **14 shared spine stops** (with Pinehurst infill at NE 130th St).
- Automated tests live in `tests/` and run with Vitest (`pnpm test`), covering pure helpers/data integrity, LED font rendering, S2 interior `112×16` LED font/state machine/canvas renderer, GPS speed estimation, GTFS-RT protobuf decoding, API routes, hooks, `ScreenBezel`, screen/app component invariants, display sizing invariants, and official/calibrated display colors & overlay behavior (`12` test files, `117` tests).
