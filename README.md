# Debate Timer

A minimal, zero-dependency Debate Timer web app for students, coaches, and adjudicators. Built to deploy to **Cloudflare Workers** and export as a **self-contained single-file offline HTML** (`dist/debate-timer.html`).

## Features

- **Minimal Apple / Material 3 Interface:** Clean icon-only controls (`Reset`, `Play/Pause`, `Bell`, `Switch Team`), animated format & round-sequence dropdowns, slim progress line, and concise Settings with `i` info popovers. WCAG 2.1 AA contrast verified across Light and Dark themes.
- **7 Official Presets + Prep Timers + SSSDC Reply Conferral + Crossfire:**
  - **SSSDC Div 1/2** — `60:00` prep, `6:00` substantive (1:00 protected, 20s grace), `2:00` reply conferral, `3:00` reply (15s grace)
  - **SSSDC Div 3** — `60:00` prep, `5:00` substantive (1:00 protected, 20s grace), `2:00` reply conferral, `3:00` reply (15s grace)
  - **Wits and Words** — `30:00` prep, `4:00` substantive (1:00 protected, 15s grace), `2:00` reply (15s grace)
  - **WSDC** — `60:00` prep, `8:00` substantive (1:00 protected, 15s grace), `4:00` reply (15s grace)
  - **BP (British Parliamentary)** — `15:00` prep, `7:00` speech (1:00 protected, 15s grace) + `5:00` novice option
  - **AP (Asian Parliamentary)** — `30:00` prep, `7:00` substantive (1:00 protected, 15s grace), `4:00` reply (15s grace)
  - **WSC (World Scholar's Cup)** — `15:00` prep, `4:00` speeches (no POIs, 1m left bell), `1:00` confers, `1:30` feedback prep & delivery
  - **Crossfire (Alternating Dual-Clock)** — Side A vs Side B alternating clock where, once one team exhausts their time, the remaining team still exhausts all of their remaining time.
- **Interactive Round Sequence Builder:** Standard speech mode supports any speaker count (up to 24 steps) with 1-click templates (`1v1`, `2v2`, `3v3`, `3v3 + Replies`, `BP`), drag-and-drop / arrow reordering, and inline step duplication.
- **Round Stepper (Prev / Next / Skip):** Step cleanly through `Prep -> 1st Prop -> ... -> Reply Conferral -> Opp Reply -> Prop Reply`, jump to any speaker via dropdown, or skip Prep/Conferral/speakers with one click (`[` Prev, `]` Next, `Shift+]` Skip).
- **Web Audio API Bells & Visual Signals:** Offline Brass Bell / Table Knock / Soft Chime (1x protected, 2x time's up, 3x grace), configurable 10s/5s/Time's Up color alerts, optional POI open/close color flashes, and Time's Up overtime vs custom text mode.
- **Flexible Export / Import & Custom-Baked Offline HTML:** Export all settings + timers, timers only, or user-selected timers as JSON, share link (`#config=...`), or baked into a standalone `debate-timer.html`.

## Add It to Your Website

See the [setup guide](docs/SETUP.md) for copying it into a site, embedding it and choosing the theme.

## Themes

System, Light, Dark and Dialogic Kid Mode, chosen in Settings, with `?theme=dialogic-kid`, or as a site default. `npm run build` writes two copies that differ only in that default: `dist/public/` (System) and `dist/dialogic/` (Kid Mode).

## Local Build & Tests

Requires Node.js >= 20 (zero npm dependencies).

```bash
npm run build   # Builds dist/public/ and self-contained dist/debate-timer.html
npm test        # Runs unit, stepper, contrast, export/bake, Worker, and self-containment tests
npm run check   # Build + test
```

## Cloudflare Worker Deployment

Configured via `wrangler.toml` (Workers Static Assets + `worker/index.js` serving `/download`):

```bash
npm run build
npx wrangler dev      # Local preview
npx wrangler deploy   # Deploy when approved
npx wrangler deploy --env dialogic   # Kid Mode reference copy
```

## Licence

[MIT](LICENSE). The Montserrat and Roboto fonts are under the SIL Open Font License; their licences are in `src/fonts/`. The Dialogic name and logo are not covered by the MIT licence.
