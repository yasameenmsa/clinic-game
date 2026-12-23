# Build Prompt: 3D Physiotherapy Clinic Management Game

## 1. Role
You are a senior web game developer and game designer. Build an educational 3D web game that teaches physiotherapists to run a clinic as a business.

## 2. Vision
- The player rents a small space and grows it over **100 levels** into a clinic network.
- Version 1 role: clinic **manager** (money, operations, growth).
- Future role (design the data for it, do not build it): **therapist** (patient care).
- Style: the fast click-based time-management loop of Farm Frenzy, with original names, art and UI only.

## 3. Tech
- TypeScript, Vite, Three.js. HTML/CSS for HUD and menus.
- Fixed isometric camera, low-poly shapes, no external assets.
- Mouse and touch, responsive. Arabic UI, RTL layout.
- Game logic separate from rendering.
- One JSON file per level: `id, chapter, title, goal, startingBudget, timeLimit, prices, patientTypes, events, choices, winRules, starRules, lesson`.
- Save progress in `localStorage`.
- Patient object: `id, name, gender, ageGroup, condition, patience, visits, satisfaction, paymentBehavior`.
- Therapist object: `id, name, gender, salary, speed`.

## 4. Currency
Palestinian pound, shown as **ج.ف**, with an original coin icon. Used in the HUD, prices, floating text and reports.

## 5. Core loop
1. Patient arrives.
2. Player registers them at reception (2s).
3. Player assigns a free bed in an allowed section.
4. Session runs (12s), one therapist per bed.
5. Player collects payment.
6. Player cleans the bed (3s, costs 5).

A patient waiting more than 20s leaves and reputation drops.

## 6. Gender-separated sections (all levels)
- A women's section and a men's section, each with its own beds, therapists and waiting area. Shared reception.
- Women therapists treat women only. Men therapists treat men only.
- Children (under 12) can be treated by any therapist, in either section.
- Block invalid assignments with a short message.
- Demand differs between sections, so the player decides where to add beds and staff.
- The end report shows revenue, salary and idle time per section.

## 7. Screens and feedback
- Screens: main menu, chapter map (locks and stars), level briefing, shop, gameplay, pause, end report, settings (sound, restart).
- HUD: money, timer, goal progress, reputation.
- Floating +/- amounts and a patience bar above each patient.
- Short tutorial in level 1.
- End report: revenue, rent, salaries, equipment, supplies, net profit, lost patients, stars, and one business lesson based on the player's own decisions.
- Stars: 1 = goal met, 2 = also lost 2 patients or fewer, 3 = also lost none.

## 8. Design rules
- Profit, speed and care quality must sometimes conflict.
- No single obviously correct choice.
- Each level teaches one new idea and reuses earlier ones.
- Each level has its own starting budget.
- Every level must be winnable and losable. Simulate and retune the numbers below if needed, and report every change.

## 9. Chapter 1: Foundation (build in full)

| # | Level | Gameplay | Win condition |
|---|---|---|---|
| 1 | Open your clinic | Budget 1000. Rent A (300, patient every 14s) or B (450, every 10s). Open ONE section (women or men): only that gender and children arrive. Bed 200, optional second bed. Session 50. No salaries yet. 4 min. | 12 patients and at least 950 |
| 2 | Budget | Split 1500 over rent, equipment, supplies, reserve. Open the second section (partition 100, bed 200). Salaries start (200 per therapist). A 250 breakdown occurs. | 15 patients, never below zero |
| 3 | Negotiate | Rent starts at 500. Three dialogue rounds: longer lease, advance payment, or walk away, each with a trade-off. | Rent 400 or less, then 14 patients |
| 4 | Contract | Compare 3 leases (rent, deposit, maintenance, exit penalty). A later event exposes weak clauses. | Finish with 900 |
| 5 | License | Fictional safety, hygiene and records checklist with cost and waiting time. Skipping risks a fine. | Pass inspection, 12 patients |
| 6 | Interior | Place reception, beds and chairs on a grid. Layout changes walking time and patience. | 18 patients, average wait under 15s |
| 7 | First device | Buy, rent or skip. Adds 20 to suitable sessions only. | Device income covers its cost |
| 8 | Pricing | Session price 40, 50 or 70. Affects demand and patience. One change allowed mid-level. | 700 profit, reputation above 70% |
| 9 | Launch | 300 across flyers, social media and doctor visits, with different delay and reach. | 20 patients, under 20 spent per patient |
| 10 | First month exam | 4 weekly rounds: budget, pricing, device, marketing, random events. Weekly cash flow chart. | All bills paid, positive net profit |

## 10. Chapters 2 to 10 (show locked on the map, 10 levels each)

| Chapter | Levels in order (the 10th is the chapter exam) |
|---|---|
| 2 First patients | reception, booking, session length, cancellations, patient file, payment, debts, complaints, reviews, exam: 20 patients |
| 3 Finance | revenue, fixed costs, variable costs, profit, cash flow, break-even, cost per session, emergency fund, taxes, exam: cash crisis |
| 4 Marketing | audience, social media, doctor referrals, ad budget, patient acquisition cost, packages, discounts, reputation, competitor, exam: campaign |
| 5 Team | secretary, first hire, interviews, salaries, shifts, training, incentives, conflict, resignation, exam: a week without you |
| 6 Operations | scheduling, waiting time, inventory, maintenance, hygiene, protocols, automation, privacy, device failure, exam: peak day |
| 7 Quality | adherence, outcomes, satisfaction, follow-up, admin error, safety, sales ethics, timely discharge, audit, exam: profit vs quality |
| 8 Services | pilates, athletes, pediatrics, elderly, home visits, group sessions, telehealth, product sales, company contracts, exam: which service to drop |
| 9 Expansion | loan, partnership, bigger space, large equipment, KPIs, delegation, shift manager, feasibility study, second branch, exam: opening |
| 10 Network | branches, quality standards, brand identity, central purchasing, franchise, investor, media crisis, recession, exit plan, final challenge |

## 11. Work plan
1. Phase 1: engine and level 1 only. Then **stop**, explain how to run it, and wait for feedback.
2. Phase 2: levels 2 to 4. Stop.
3. Phase 3: levels 5 to 7. Stop.
4. Phase 4: levels 8 to 10. Stop.

Never break earlier levels. No placeholder buttons or unfinished features in a delivered phase (locked chapters on the map are the only exception).
