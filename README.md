# Debate Timer

A minimal, zero-dependency debate timer web app for students, coaches, and adjudicators. Deploy it to Cloudflare Workers, copy the static files into any site, or download it as a self-contained single-file offline HTML app (`dist/debate-timer.html`).

**Live:** [debate-timer.alternativeley.workers.dev](https://debate-timer.alternativeley.workers.dev) (System theme) | [debate-timer-dialogic.alternativeley.workers.dev](https://debate-timer-dialogic.alternativeley.workers.dev) (Dialogic Kid Mode)

> [!TIP]
> Add `/download` on either hosted instance to save a self-contained offline copy (`debate-timer.html`) that works with no network access.

## Screenshots

| Light theme (SSSDC Div 1/2) | Dark theme (Crossfire) |
| --- | --- |
| ![Light theme speech timer](docs/screenshots/light.png) | ![Dark theme Crossfire dual clock](docs/screenshots/dark-crossfire.png) |

| Dialogic Kid Mode (WSDC) | Settings |
| --- | --- |
| ![Dialogic Kid Mode speech timer](docs/screenshots/dialogic-kid.png) | ![Settings dialog](docs/screenshots/settings.png) |

## Features

- **Minimal UI and themes:** Clean icon-only controls (`Reset`, `Play/Pause`, `Bell`, `Switch Team`), animated menus, slim progress bar, optional Screen Wake Lock, and concise Settings with info popovers. Four themes (`system`, `light`, `dark`, `dialogic-kid`) with WCAG 2.1 AA contrast verified across Light, Dark, and Kid Mode.
- **Official presets + Crossfire:** Seven standard speech formats plus an alternating dual-clock Crossfire mode (see table below).
- **Round stepper and sequence builder:** Step through `Prep -> Speakers -> Reply Conferral -> Replies`, jump to any step, or skip with one click. Custom formats support up to 8 speech types and 24 steps, with quick templates (`1v1`, `2v2`, `3v3`, `3v3 + Replies`, `BP (8)`), drag-and-drop or arrow reordering, duplication, and up to 12 custom bells per speech.
- **Offline audio and visual signals:** Synthesized Web Audio API sounds (`Bell`, `Knock`, `Chime`) with no audio files needed (`1x` protected time, `2x` time's up, `3x` grace ended), configurable warning/critical colour alerts (`wash` or `accent`), optional POI open/close flashes, and Time's Up overtime vs custom text mode.
- **Export, import, and baked offline HTML:** Export all settings and presets, timers only, or selected presets as JSON, a `#config=...` share link (up to 16 KB), or a clean/baked standalone `debate-timer.html`.
- **Privacy by default:** No analytics, cookies, accounts, or backend calls. State is stored locally in `localStorage` (`debate-timer-state:v3`, scoped per `bakedId` for baked offline copies).

## Built-in Formats

| Format | Prep | Substantive / Speech | POIs & Grace | Extras |
| --- | --- | --- | --- | --- |
| **SSSDC Div 1/2** | 60:00 | 6:00 | 1:00 protected, 20s grace | 2:00 reply conferral (30s bell), 3:00 reply (15s grace) |
| **SSSDC Div 3** | 60:00 | 5:00 | 1:00 protected, 20s grace | 2:00 reply conferral (30s bell), 3:00 reply (15s grace) |
| **Wits and Words** | 30:00 | 4:00 | 1:00 protected, 15s grace | 2:00 reply (15s grace) |
| **WSDC** | 60:00 | 8:00 | 1:00 protected, 15s grace | 4:00 reply (15s grace) |
| **BP** | 15:00 | 7:00 | 1:00 protected, 15s grace | 5:00 novice speech option |
| **AP** | 30:00 | 7:00 | 1:00 protected, 15s grace | 4:00 reply (15s grace) |
| **WSC** | 15:00 | 4:00 | No POIs, 1m warning bell, 15s grace | 1:00 confers, 1:30 feedback prep & 1:30 feedback |
| **Crossfire** | None | 3:00 vs 3:00 (default) | Dual-team alternating clock | Remaining team exhausts all remaining time after opponent finishes |

> [!NOTE]
> Prep timers automatically include a 5-minute warning bell when duration is 10+ minutes and a 1-minute warning bell when duration is 3+ minutes.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start / pause timer |
| `R` | Reset timer |
| `B` / `Shift+B` | Manual bell (1 strike / 2 strikes) |
| `M` | Mute / unmute audio |
| `F` | Toggle fullscreen |
| `H` | Toggle speaker bar HUD (in fullscreen) |
| `[` / `]` | Previous / next speaker (speech mode) |
| `Shift+]` or `}` | Skip speaker (speech mode) |
| `Tab` or `S` | Switch active team (Crossfire mode) |
| `1` / `2` | Select Side A / Side B (Crossfire mode) |
| `Esc` | Close open menus, popovers, or modals |

## Quick Start

Requires **Node.js >= 20** (zero npm dependencies).

```bash
npm run build   # Builds dist/public/, dist/dialogic/, and dist/debate-timer.html
npm test        # Runs unit, stepper, contrast, export/bake, Worker, and self-containment tests
npm run check   # Build + test
npm run dev     # Local Cloudflare Workers preview (npx wrangler dev)
```

`npm run build` produces two static bundles that differ only in their default theme (`<meta name="debate-timer-theme">`), plus the self-contained single-file offline HTML with base64-inlined Montserrat and Roboto fonts:

- `dist/public/` — defaults to `system`
- `dist/dialogic/` — defaults to `dialogic-kid`
- `dist/debate-timer.html` — single-file offline bundle (also copied into `dist/public/` and `dist/dialogic/`)

## Themes & Hosting

Visitors can choose `system`, `light`, `dark`, or `dialogic-kid` in **Settings**, override it per link with `?theme=dialogic-kid`, or set a site default via `<meta name="debate-timer-theme" content="...">`.

See [docs/SETUP.md](docs/SETUP.md) for copying the built folder into an existing website, embedding it in an `<iframe>`, and configuring themes.

## Cloudflare Worker Deployment

Configured via [wrangler.toml](wrangler.toml) using Workers Static Assets and [worker/index.js](worker/index.js):

```bash
npm run build
npx wrangler deploy                  # Public copy (dist/public/)
npx wrangler deploy --env dialogic   # Dialogic Kid Mode copy (dist/dialogic/)
```

The Worker only allows `GET` and `HEAD`, adds security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), and serves `/download` as an attachment (`debate-timer.html`). Cross-origin embedding is blocked by default (`X-Frame-Options: SAMEORIGIN`); set `FRAME_ANCESTORS` (space-separated origins) in `wrangler.toml` to allow specific sites to embed it.

## Project Layout

| Path | Purpose |
| --- | --- |
| `src/` | App HTML, CSS, ES modules (`presets.js`, `round-stepper.js`, `timer-engine.js`, `crossfire-engine.js`, `audio.js`, `app.js`), and bundled fonts |
| `scripts/build.mjs` | Zero-dependency bundler, font inliner, syntax check, and self-containment assertions |
| `worker/index.js` | Cloudflare Worker entry point for security headers, caching, and `/download` |
| `tests/timer-engine.test.mjs` | Node built-in test suite covering presets, engines, stepper, export/baking, contrast, stacking layers, build, and Worker |
| `docs/SETUP.md` | Website integration, embedding, and theme configuration guide |
