# Phase 1 Plan — Engine + Level 1 only

Source prompt: `clinic-game-prompt.md` (§11 Phase 1: engine and level 1 only, then stop).
Approved by the user with one amendment: **use React** for the UI layer.
Split into 8 sessions of 1–2 hours. Code is written session by session; the user
tests each session before the next starts. No code beyond the current session scope.

## Global rules (all sessions)

- Stack: TypeScript (strict), Vite, **React (UI/HUD/menus only)**, Three.js (canvas,
  mounted and driven imperatively from React via refs/effects). No external assets.
  Chosen for speed of development and runtime (user delegated the stack choice):
  Vite HMR + instant type errors while coding; imperative Three.js loop (never
  React state per frame), capped `devicePixelRatio`, low-poly primitives, and
  zero per-frame allocations so it stays smooth on mobile and PC.
- **Minimalist design:** generous whitespace, flat surfaces, system font stack,
  large touch targets, Arabic copy kept short. Decoration never competes with
  gameplay information. Section colour coding is consistent everywhere
  (3D scene, setup cards, report rows): **women's section pink, men's section
  sky blue**.
- Arabic UI, RTL layout (`lang="ar" dir="rtl"`). Currency: Palestinian pound shown as
  **جنيه فلسطيني**, integer amounts only.
- Game logic (`src/logic/`, pure TypeScript, no DOM/React/Three imports) strictly
  separate from rendering (`src/render/`) and UI (`src/ui/*.tsx`, `src/App.tsx`).
- One JSON file per level, fields per prompt §3:
  `id, chapter, title, goal, startingBudget, timeLimit, prices, patientTypes, events, choices, winRules, starRules, lesson`.
- Clean code: small single-purpose modules, no unused exports/files/dependencies,
  no TODOs, no placeholder buttons or unfinished features in a delivered session
  (locked map entries are the only exception, per prompt §11), no leftover
  `console.log` in shipped code paths.
- Clean artifacts: `.gitignore` covers `node_modules/`, `dist/`, `coverage/`,
  `test-results/`, `*.log`, `.env*`. Scratch files, screenshots, and sim outputs are
  deleted in the same session that creates them (the kept sim tool is `tools/`, not
  scratch). Every session ends with typecheck + tests + build green and
  `git status --short` showing only intended files.
- Every level must be winnable and losable; numbers are simulated and every retune
  is reported (prompt §8).

### Load-bearing decision: player-as-therapist in Level 1

The user chose "player is therapist" for L1 (no salaries yet, prompt §9 L1).
If the player were physically locked to one bed for the full 12s session,
throughput is ~17s per patient serial (2s register + 12s session + 3s clean)
against spawns every 10–14s and 20s patience — the L1 win condition
(12 patients and ≥950 جنيه فلسطيني in 4 min) is very likely unreachable, violating §8.

**Adopted interpretation (validated by the Session 1 simulation gate):** the player
is the L1 `Therapist` object (salary 0, speed 1). Assigning a patient to a bed
assigns the player to that bed and starts the 12s session timer running in the bed;
the player is then free to register/clean at the other bed. One therapist per bed
still holds (a bed's session needs its assigned therapist). If the Session 1 gate
shows this interpretation unwinnable too, fall back to retuning L1 JSON numbers
(spawn interval / session length) and report the change — do not silently change
the rule.

### Player profile: gender chosen at sign-in (user spec)

The player signs in once and chooses their character's gender (saved in the
profile). In Level 1 the opened section is the player's own gender section —
its beds are the player's beds — so the setup screen shows the section as
derived, not chosen. When the player levels up (Level 2+, Phase 2), hiring a
therapist of the other gender opens the second section, which is how the
other room becomes active. Phase 1 builds the sign-in choice and the profile
save only; hiring is Phase 2.

## Session 1 — Scaffold, data contracts, balance gate (1.5h)

- **Goal:** Runnable empty RTL React shell + level/patient/therapist schemas + proof
  the L1 numbers work under the adopted interpretation.
- **Files to create:** `package.json`, `vite.config.ts`, `tsconfig.json`,
  `index.html`, `.gitignore`, `README.md`, `src/main.tsx`, `src/App.tsx`,
  `src/index.css`, `src/game/types.ts`, `src/data/levels/level-01.json`,
  `tools/simulate-l1.ts`. `git init` in the project root (`/home/yasmeen/Game`).
- **Tasks, in order:**
  1. Vite + React + TS scaffold; install `three`; devDeps `@vitejs/plugin-react`,
     `@types/react`, `@types/react-dom`, `@types/three`, `vitest`, `tsx`.
     Scripts: `dev`, `build`, `typecheck`, `test`, `sim`.
  2. `<html lang="ar" dir="rtl">`, system font stack (no external fonts/assets).
  3. `src/game/types.ts`: `LevelDef` with every §3 field; `Patient`
     (`id, name, gender, ageGroup, condition, patience, visits, satisfaction, paymentBehavior`);
     `Therapist` (`id, name, gender, salary, speed`).
  4. `level-01.json` with prompt §9 L1 numbers: budget 1000, rent A (300, spawn 14s)
     / B (450, spawn 10s), bed 200, session price 50, 4 min, win = 12 patients and
     cash ≥950. Patient mix: chosen section gender + children only.
  5. `tools/simulate-l1.ts`: deterministic queue simulation of A/1-bed, B/1-bed,
     B/2-beds under the adopted interpretation (and the literal-lock variant for
     comparison). Record the decision and any retune in `README.md`.
  6. Cleanup: `.gitignore` in place, no scratch files left behind.
- **Acceptance criteria:** `npm run dev` serves a blank Arabic RTL page, console
  clean; `npm run typecheck` and `npm run build` pass; JSON contains every §3 field;
  sim output states winnable/losable per setup.
- **How the user tests it:** open the dev URL at desktop and phone widths; confirm
  RTL blank page and no console errors.
- **Risks:** single-therapist math unwinnable even under the adopted interpretation
  → gate decides retune before any gameplay code; no webfont allowed → system stack only.

## Session 2 — Pure game logic core, headless (1.5h)

- **Goal:** Full L1 rules playable in tests with zero rendering or React.
- **Files to create:** `src/logic/state.ts`, `src/logic/rules.ts`,
  `src/logic/economy.ts`, `src/logic/patients.ts`, `tests/logic.test.ts`.
- **Tasks, in order:**
  1. State machine: arrived → registering (2s) → awaitingBed → inSession (12s,
     player-therapist assigned) → awaitingPayment → paid → bedDirty → cleaning
     (3s, −5 جنيه فلسطيني) → free. Waiting >20s (not yet registered) → leaves, reputation drops.
  2. Rules: gender-separated sections; women therapists treat women only, men treat
     men only; children (<12) any therapist, either section; invalid assignment
     returns a short message key, no state change.
  3. Economy: integer cash; immediate win (12 served ∧ cash ≥950); lose at 4:00;
     stars (1 = win, 2 = lost ≤2, 3 = lost 0).
  4. Patient factory: Arabic name/age pools; L1 spawn mix (chosen gender + children).
  5. Vitest cases covering the above, including a headless end-to-end patient.
- **Acceptance criteria:** `npm test` green, including end-to-end lifecycle,
  gender-block, child-exception, patience-leave, win/lose/star cases; no
  DOM/React/Three imports inside `src/logic/`.
- **How the user tests it:** run `npm test`; read the named cases pass; skim one
  full simulated patient lifecycle in test output.
- **Risks:** busy-bed reassignment mid-session → rejected in L1; patience during
  registration → fixed rule documented in code ("expires only while not yet registered").

## Session 3 — 3D isometric clinic scene (1.5h)

- **Goal:** The clinic exists visually and is clickable; logic and React UI untouched
  except for mounting the canvas.
- **Files to create:** `src/render/scene.ts`, `src/render/clinic.ts`,
  `src/render/figures.ts`, `src/render/pick.ts`. **Change:** `src/App.tsx`,
  `src/main.tsx` (canvas mount via ref; render loop owned by `src/render/`).
- **Tasks, in order:**
  1. Renderer + fixed isometric camera, resize handling, devicePixelRatio capped.
  2. Clinic room as a cutaway diorama in the style of the user's reference
     room (https://yasameenmsa.github.io/my-room-3d/): soft pastel minimalist
     room shell (floor, low cutaway walls, window), furniture built from
     primitives with gentle shadows — shared reception desk, waiting chairs,
     treatment beds, privacy curtain/partition, shelf and plant. **Women's
     section in pink, men's section in sky blue** (floor tint, bedding,
     curtains, signage). Signage via generated canvas textures, no external
     assets and no copied code/models from the reference. Layout (user spec):
     entrance door at the front, reception desk just inside the entrance,
     exactly 3 shared waiting chairs, and two separate treatment rooms —
     women's (pink) and men's (sky blue). In Level 1 only the opened room is
     active; the other room is shown closed with a bed inside (inactive).
  3. Figure factory: patient/therapist primitives; patience bar (two planes) above patients.
  4. Raycast picking returning entity IDs (patient / reception / bed / payment / clean),
     with generous invisible hit boxes for touch.
- **Acceptance criteria:** scene renders at desktop and phone widths without distortion;
  every bed/reception/figure clickable (dev-only ID log); no per-frame allocations in
  the render loop.
- **How the user tests it:** open dev URL, resize the window, click/tap beds and
  figures, confirm hit feedback.
- **Risks:** touch raycast misses → hit boxes; Arabic canvas-texture labels
  mirrored/blurry → generate at 2× and check visually in this session.

## Session 4 — React menus, map, setup, HUD shell (2h)

- **Goal:** Every prompt §7 screen navigable; setup math correct; gameplay not yet wired.
- **Files to create:** `src/App.tsx` (screen router), `src/state/save.ts`
  (profile + settings persistence; Session 6 expands it with stars),
  `src/ui/SignIn.tsx`, `src/ui/Menu.tsx`, `src/ui/ChapterMap.tsx`,
  `src/ui/chapters.ts`, `src/ui/Setup.tsx`, `src/ui/Hud.tsx`, `src/ui/Settings.tsx`,
  `src/ui/GameShell.tsx`, `src/index.css`.
- **Tasks, in order:**
  1. Sign-in first (no saved profile): choose character gender (female/male
     cards), saved to the profile; returning players skip it. Then router:
     menu → chapter map (Ch.1: L1 open, L2–10 locked; Ch.2–10 locked) →
     briefing/setup → game → pause; report arrives in Session 6. Settings
     overlay (sound toggle, restart level). The setup screen absorbs the shop
     for Phase 1 (no separate shop screen).
  2. Setup: rent A/B cards (price + spawn-rate effect shown), section shown as
     derived from the player's gender (not a choice in Level 1), beds 1–2 ×200,
     live budget `1000 − rent − beds`, Start disabled when invalid.
  3. HUD (React, driven by Session 2 state via a subscription bridge in
     `src/app/session.ts`): money جنيه فلسطيني, timer, goal progress (patients/12, cash/950),
     reputation; pause button.
  4. Arabic RTL styling; verify no mirrored timer/progress bugs.
- **Acceptance criteria:** full click-through menu→map→setup→game shell→pause→settings
  with no dead buttons (locked entries show lock only); setup math correct for all
  rent×bed combinations, never negative.
- **How the user tests it:** click through every screen; try invalid setup
  (rent B + 2 beds); check RTL layout and text overflow at phone width.
- **Risks:** RTL CSS mistakes caught here, not later; scope creep into a separate
  shop screen is explicitly deferred.

## Session 5 — Core loop playable (2h)

- **Goal:** Serve a patient end-to-end by clicking; then attempt a full level.
- **Files to create:** `src/app/session.ts` (wires logic tick + picking + React HUD
  state), `src/ui/feedback.tsx` (floating amounts, toasts). **Change:**
  `src/render/figures.ts` (movement), `src/ui/Hud.tsx`.
- **Tasks, in order:**
  1. Click patient → reception (2s progress), done patient → bed (invalid = Arabic
     toast, no state change), session 12s with player-therapist figure at the bed,
     payment click → floating `+50 جنيه فلسطيني`, dirty bed → clean click (3s, `−5 جنيه فلسطيني`;
     bed blocked until clean).
  2. Spawning per rent choice; patience bars draining; leave-at-20s walk-out +
     reputation drop reflected in HUD.
  3. Figure movement as straight lerps (queue→reception→bed→exit); figures follow
     logic state every frame and never own timers.
  4. Clock advances only in `playing`; pause freezes all timers (logic + patience).
- **Acceptance criteria:** one patient served fully; wrong-section assignment blocked
  with message; one patient expires by waiting >20s; pause mid-session freezes timers.
- **How the user tests it:** play ~2 minutes (register, assign, pay, clean);
  deliberately idle past 20s; pause and resume.
- **Risks:** click overlap → pick priority patient > bed > reception; animation/logic
  desync → single source of truth in `src/logic/`.

## Session 6 — Win/lose, stars, report, save (1.5h)

- **Goal:** Levels end correctly and progress persists across reloads.
- **Files to create:** `src/logic/report.ts`, `src/state/save.ts`,
  `src/ui/Report.tsx`. **Change:** `src/app/session.ts`, `src/App.tsx`.
- **Tasks, in order:**
  1. Immediate win check after each payment; lose at 4:00; stars per §7.
  2. End report: revenue, rent, salaries (0 in L1, shown), equipment (beds),
     supplies (cleaning), net profit, lost patients, stars, per-section
     revenue/salary/idle time, and one lesson derived from the player's actual
     decisions (rent choice vs spawn pressure, 2nd-bed utilization, lost-patient
     cause). Numbers must reconcile: `1000 − rent − beds + revenue − cleaning = final cash`.
  3. Versioned `localStorage` save: L1 stars, settings. Map reads it on load;
     restart clears the run only, not stars.
- **Acceptance criteria:** win and lose runs both reachable; report arithmetic
  reconciles to HUD cash; reload shows earned stars; corrupt/old-version save falls
  back to fresh state.
- **How the user tests it:** force a win (rent A, 1 bed) and a loss (timer expiry);
  reload and check stars persist; verify report sums by hand.
- **Risks:** win-check ordering (12th payment vs later cleaning spend) → win checked
  immediately on payment; lesson misattribution → lesson uses the single largest
  measured factor only.

## Session 7 — Tutorial, feedback, sound, responsiveness (1.5h)

- **Goal:** A first-time player completes L1 guided, on phone or desktop.
- **Files to create:** `src/ui/Tutorial.tsx`, `src/audio/sound.ts`. **Change:**
  `src/app/session.ts`, `src/ui/Hud.tsx`, `src/ui/feedback.tsx`, `src/index.css`.
- **Tasks, in order:**
  1. L1 tutorial steps keyed to logic events (register → assign bed → start session →
     collect → clean), highlighting the exact clickable target; first run only (save flag).
  2. Floating ± amounts at the target, patience urgency color, invalid-action toast.
  3. Synthesized WebAudio sounds (click/coin/error/clean), no audio assets; respects
     the settings toggle; audio context created on first user gesture.
  4. Touch targets ≥44px; HUD usable at 360px width without overlap.
- **Acceptance criteria:** fresh save → tutorial guides one full patient with no prior
  instructions; sound toggle mutes immediately and persists; no horizontal scroll at 360×640.
- **How the user tests it:** clear the save, replay the L1 start at phone viewport;
  toggle sound; idle a patient and watch patience feedback.
- **Risks:** tutorial desync if the player acts out of order → steps keyed to logic
  events, not clicks; browser autoplay policy → init audio on first tap.

## Session 8 — Balance simulation, retune, final cleanup (1–2h)

- **Goal:** L1 proven winnable *and* losable; Phase 1 delivered clean, then stop
  for user feedback (prompt §11). No Level 2 work.
- **Files to change:** `src/data/levels/level-01.json` (numbers only, every change
  logged), `tests/balance.test.ts`, `tools/simulate-l1.ts`, `README.md`.
  Delete any scratch files found.
- **Tasks, in order:**
  1. Headless balance sim over strategies (rent A/B × 1/2 beds × section) driving the
     Session 2 logic: at least one setup must win and at least one sensible setup must
     lose. Retune only JSON numbers (spawn interval, child mix %, patience) if needed;
     report every change.
  2. Manual win and lose playthroughs.
  3. Cleanup pass: scratch/sim outputs, dev-only logging, unused exports/deps removed;
     final `git status` review — intended source files only.
  4. README: install, `npm run dev`, controls, save behavior, known Phase 1 limits.
  5. Stop and wait for feedback.
- **Acceptance criteria:** typecheck + tests + build all green; sim table documented in
  README; no artifacts in the repo (no `dist/`, logs, screenshots, TODOs); L1
  completable start→report on desktop and phone viewport.
- **How the user tests it:** cold-start from README, play one winning and one losing
  run, check the sim table matches the feel.
- **Risks:** sim assumes perfect clicks vs manual feel → require ≥15% win margin under
  sim before shipping numbers; retune creep into L2 mechanics → JSON numbers only.

## Explicitly not in Phase 1

Levels 2–10 content; hiring/salary UI (data fields exist; L1 therapist is the player
at salary 0); a separate shop screen; the therapist (patient-care) role; any asset files.
