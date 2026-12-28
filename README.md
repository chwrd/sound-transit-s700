# Sound Transit S700 PIMS

Interactive Passenger Information Management System (PIMS) simulator for Sound Transit Siemens S700 light rail vehicles operating on the Link **1 Line** and **2 Line**.

Built with Next.js 16 (App Router, Turbopack, Cache Components, Partial Prefetching), React 19, Tailwind CSS v4, and TypeScript.

## Displays

The zero-scroll dashboard renders six aspect-locked displays inside expandable bezels (click any screen to open a lightbox view; press `Esc` to close):

| Display | Aspect / Matrix | Description |
|---|---|---|
| **Front LED** | `144×24` | Circular line bullet and single- or two-line destination headsign |
| **Side LED** | `192×16` | Line bullet, headsign, and phase-aware current/arriving/next station |
| **Interior LED** | `256×16` | Station announcements, door-side indicators, and scrolling service alerts |
| **Overhead Strip LCD** | `36:9` | Windowed 8-stop route thermometer with transfer dots, animated train marker, and next-stop callout |
| **Overhead Info Left** | `16:9` | Next-stop hero view, ETA, animated door-side schematic, and transfer badges |
| **Overhead Info Right** | `16:9` | Auto-cycling slides (Service Alerts, Upcoming Stops ETAs, Connections) with pin/lock support in Sim mode |

## Modes

- **Sim Mode (default):** Runs locally with seeded Link 1 Line (`101`–`103`) and 2 Line (`201`–`203`) trains and no API key required. Use the collapsible **Controls** drawer to pause/step, adjust speed (`0.5×`–`10×`), scrub stops, flip direction, override phase/doors/delay, inject alert presets, lock the right LCD slide, and toggle amber/white LEDs or diode bloom.
- **Live Mode:** Polls server-side API routes every 12 seconds for OneBusAway Puget Sound train telemetry and Sound Transit GTFS-RT service alerts. If `OBA_API_KEY` is missing or the upstream API fails, an inline banner offers retry or switching back to Sim mode.

## Getting Started

Install dependencies and start the development server with `pnpm`:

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
| `pnpm exec tsc --noEmit` | Run TypeScript typechecking |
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

- `GET /api/trains?line=1|2` — Live train snapshots normalized from OneBusAway and merged with line alerts (`503` if `OBA_API_KEY` is unset, `502` on upstream failure).
- `GET /api/train/[id]` — Live snapshot for a single train by snapshot ID, vehicle ID, or trip ID (`404` if not found, `503` if key missing, `502` on upstream error).
- `GET /api/alerts` — Parsed Sound Transit GTFS-RT service alerts (`502` on upstream error).

## Project Structure

```text
scripts/
  sync-gtfs.ts                  # Zero-dep Sound Transit rail GTFS sync script
src/
  app/
    api/
      alerts/route.ts           # GTFS-RT service alerts endpoint
      trains/route.ts           # Live fleet endpoint
      train/[id]/route.ts       # Live single-train endpoint
    globals.css                 # Theme tokens, scrollbar, and utility styles
    layout.tsx                  # Root layout, Geist fonts, metadata
    page.tsx                    # Main toolbar, 6-screen grid, Sim/Live wiring
  components/
    DebugDrawer.tsx             # Collapsible Sim Inspector sidebar
    ScreenBezel.tsx             # Aspect-locked bezel with lightbox modal
    screens/
      FrontLedSign.tsx          # 144x24 exterior front LED matrix
      SideLedSign.tsx           # 192x16 exterior side LED matrix
      InteriorLedStrip.tsx      # 256x16 interior LED strip
      LedMatrixCanvas.tsx       # Reusable canvas dot-matrix renderer
      ledFont.ts                # 5x7 bitmap font, wrapping, scrolling, bullets
      OverheadStripLcd.tsx      # 36:9 route map strip LCD
      OverheadInfoLcd.tsx       # 16:9 left/right overhead info LCDs
  data/
    generated/
      routes.json               # Link 1 & 2 Line route definitions
      stops.json                # Ordered station coordinates and sequences
    stationMeta.json            # Short names, door sides, and transfer badges
  hooks/
    useLiveTrain.ts             # Live polling hook for API routes
    useSimulatedTrain.ts        # Local simulation engine and overrides
  lib/
    oba.ts                      # OneBusAway & GTFS-RT fetching/normalization
    types.ts                    # Shared TypeScript interfaces
```

## Notes

- Generated route data currently covers the 1 Line (23 stops: Angle Lake – Lynnwood City Center) and the 2 Line (8 stops: South Bellevue – Redmond Technology).
- No automated test suite is currently configured.
