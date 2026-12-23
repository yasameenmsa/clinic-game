# إدارة العيادة — Clinic Game

Educational 3D web game that teaches physiotherapists to run a clinic as a
business: **100 levels across 10 chapters**. Chapters 1–2 (levels 1–10) are
hand-authored; levels 11–100 are generated from the chapter topics on the
same engine (`tools/generate-levels.ts`) and balance-checked by the test
suite. Plan for Phase 1: `docs/plans/phase-1.md`.

## Play

- **Play online:** https://yasameenmsa.github.io/clinic-game/
- **How to play (full Arabic guide):** [`docs/how-to-play.md`](docs/how-to-play.md)
  — also available in-game from **كيف تلعب؟** on the main menu.
- **Promo / demo video (70s):** [`public/clinic-game-ad.mp4`](public/clinic-game-ad.mp4)
  (served at `/clinic-game/clinic-game-ad.mp4`).

## Run (development)

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`). The UI is Arabic,
RTL, mouse + touch, and responsive for phone and PC.

## Production build and deploy

```bash
npm run build       # typecheck + vite build → dist/
npm run preview     # serve dist/ locally to verify before deploying
```

Deploy the `dist/` folder as a static site on any host (GitHub Pages, Netlify,
Vercel, nginx). `dist/` is fully static: no server, no env vars. The build
sets `base: './'` so it also works from a sub-path (e.g. GitHub Pages
`/clinic-game/`). A service worker (`public/sw.js`) caches the app shell so it
loads offline after the first visit; the manifest makes it installable to the
home screen on phones.

Progress is saved in the browser **localStorage** on the device where the game
is played (account = on-device username + salted password hash; no cloud
sync). Opening the same browser at the same URL restores the session,
stars, unlocked levels, character and settings.

## Checks

```bash
npm run typecheck   # strict TypeScript
npm test            # logic, report, auth, session and 100-level balance tests
npm run build       # production build
npm run sim         # Level 1 logic-driven balance gate
npm run generate    # regenerate levels 11-100 + levels registry
```

## Stack choices

- **TypeScript + Vite + React + Three.js** (per prompt §3, React added on
  approval). Chosen for speed both while coding (Vite HMR, instant type
  errors) and while playing: the Three.js render loop runs imperatively
  outside React, `devicePixelRatio` is capped, geometry is low-poly
  primitives, and the loop performs no per-frame allocations.
- **Minimalist design:** whitespace, one accent color, flat surfaces,
  system font stack (no external assets), large touch targets.
- **Mobile friendly:** portrait screens pull the isometric camera back so the
  whole clinic stays visible; buttons are ≥48px (52px compact breakpoint),
  single-column choice cards under 600px, compact wrapping HUD, safe-area
  padding, and invisible tap targets around every patient. The map unlocks
  levels in order across all 10 chapters.
- **Gameplay shortcuts that make phones easier:** one tap on the reception
  desk registers the next arrived patient (up to 3 registered at once); one
  tap on a free bed pulls the first compatible seated patient automatically;
  payment happens at the cashier desk with an on-head status label.
- Arabic UI, RTL. Currency: Palestinian pound, shown as **جنيه فلسطيني**, integer
  amounts only.
- Game logic (`src/logic/`) is pure TypeScript, separate from rendering
  (`src/render/`) and UI (`src/ui/`).

## Level 1 balance gate (Session 1)

`npm run sim` drives the real game logic with a fast scripted player
(perfect clicks) for every setup (rent A/B × 1/2 beds), plus an idle player:

| Setup | Served | Lost | Cash (جنيه فلسطيني) | Result |
|---|---|---|---|---|
| rent A, 1 bed | 12 | 0 | 1045 | won |
| rent A, 2 beds | 15 | 0 | 980 | won |
| rent B, 1 bed | 14 | 0 | 985 | won |
| rent B, 2 beds | 18 | 0 | 965 | won |
| idle (no actions) | 0 | — | 500 | lost |

Decision: **no Level 1 numbers were retuned.** Under perfect play every
setup wins, but the expensive ones win by small margins (965–985), and any
slower human play turns expired arrivals into lost patients and lost cash.
The adopted reading (session runs in the bed once started by the player) is
kept. Manual-session polish since then: circular treatment timer, seated
registered patients on the 3 waiting chairs, entrance respawn fix.

## Session status

- Session 1 (scaffold, data contracts, balance gate): complete (user-verified running).
- Session 2 (pure logic core + tests): complete, user-verified (`npm test`).
- Session 3 (3D isometric clinic scene): complete, awaiting user visual test.
  Cutaway clinic diorama like the reference room
  (https://yasameenmsa.github.io/my-room-3d/): entrance door at the front with
  reception desk inside, exactly 3 shared waiting chairs, two separate rooms —
  women's pink, men's sky blue. Level 1 demo config opens the women's room
  with 1 bed; the men's room is shown closed with a bed inside (inactive in Level 1).
- Session 4 (React sign-in with gender choice, menu, chapter map, setup, HUD
  shell): complete, awaiting user test. The player picks their gender once at
  sign-in (saved profile); Level 1 opens that gender's section. Hiring an
  other-gender therapist opens the second section in a later phase.
- Session 5 (playable core loop: click-to-register/assign/treat/pay/clean,
  moving figures, patience bars, toasts, floating amounts): complete,
  user-tested with ongoing polish (circular treatment timer, seated waiting
  chairs, entrance respawn fix).
- Session 6 (end report with stars + decision lesson, per-section idle time,
  persistent profile/stars/settings save): complete, awaiting user test.
- Session 7 (first-patient tutorial with target highlighting, synthesized
  sound effects, 44px touch targets): complete, awaiting user test.
- Session 8 (logic-driven balance sim + gate): complete. Phase 1 done.
- Login (on-device account: username + hashed password, per-device progress
  save, logout, reset): complete. Progress lives in browser local storage on
  this device; there is no cloud sync.
- Phase 2 (levels 2–4: budget + second-section hiring + breakdown event,
  rent negotiation, lease comparison + clause event): complete, awaiting
  user test. Levels unlock in order via stars on the chapter map.
- Phase 3 (levels 5–7: license checklist + inspection fine, interior grid
  placement affecting patience, device buy/rent/skip with suitable-condition
  bonus): complete, awaiting user test.
- Phase 4 (levels 8–10: pricing with a mid-level change event, launch
  marketing with delayed reach, first-month exam with weekly choice rounds
  and a cashflow chart): complete, awaiting user test.
- Chapters 2–10 (levels 11–100): generated and balance-checked by
  `tests/levels100.test.ts` (best setup wins every level under perfect play).
  The full 10-chapter map unlocks levels in order by stars.
- Production polish: static `dist/` with relative base, PWA manifest +
  icon + offline service worker, error boundary, README deploy section.
