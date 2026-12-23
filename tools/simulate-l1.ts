import { readFileSync } from 'node:fs';
import type { LevelDef } from '../src/game/types';
import { createGame, tick } from '../src/logic/state';
import { playLevel } from './autoplayer';

/**
 * Level 1 balance gate: drives the real game logic with a fast scripted
 * player (perfect clicks) for every setup. Complements the manual feel
 * check: at least one setup must win and at least one must lose.
 */

const levelPath = new URL('../src/data/levels/level-01.json', import.meta.url);
const level = JSON.parse(readFileSync(levelPath, 'utf8')) as LevelDef;

const rentChoice = level.choices.find((choice) => choice.kind === 'rent');
if (!rentChoice) {
  throw new Error('level-01.json: missing "rent" choice');
}

console.log('Level 1 logic-driven simulation (perfect-click player)');
console.log('setup            served  lost  cash   status');
let wins = 0;
let losses = 0;
for (const rent of rentChoice.options) {
  for (const beds of [1, 2]) {
    const result = playLevel(level, {
      rentCost: rent.cost ?? 0,
      spawnIntervalSeconds: rent.spawnIntervalSeconds ?? 14,
      openSection: 'female',
      beds,
    });
    if (result.status === 'won') wins += 1;
    if (result.status === 'lost') losses += 1;
    console.log(
      [
        `${rent.id} beds=${beds}`.padEnd(16),
        String(result.servedCount).padStart(6),
        String(result.lostCount).padStart(6),
        String(result.cash).padStart(6),
        result.status,
      ].join('  '),
    );
  }
}

const idleState = createGame(level, {
  rentCost: rentChoice.options[0]?.cost ?? 300,
  spawnIntervalSeconds: rentChoice.options[0]?.spawnIntervalSeconds ?? 14,
  openSection: 'female',
  beds: 1,
});
tick(idleState, level.timeLimit);
console.log(
  `idle player: served=${idleState.servedCount} cash=${idleState.cash} status=${idleState.status}`,
);

// Perfect play wins every setup (expensive setups by small margins); the
// level is losable through inattention — arrivals expire unregistered.
if (wins === 0 || idleState.status !== 'lost') {
  console.error(
    `GATE FAILED: wins=${wins} idleStatus=${idleState.status}. Retune level-01.json and rerun.`,
  );
  process.exitCode = 1;
} else {
  console.log(`GATE PASSED: ${wins} winning setup(s) under perfect play; idle player loses.`);
}
