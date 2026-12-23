import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { createGame, tick, type LevelSetup } from '../src/logic/state';
import { playLevel } from '../tools/autoplayer';

function setup(partial: Partial<LevelSetup>): LevelSetup {
  return {
    rentCost: 300,
    spawnIntervalSeconds: 14,
    openSection: 'female',
    beds: 1,
    ...partial,
  };
}

describe('Phase 3 levels (perfect-click autoplayer)', () => {
  it('Level 5: wins only with the license completed', () => {
    const passed = playLevel(
      LEVELS[5],
      setup({ licensePassed: true, spawnDelaySeconds: 45, upfrontFees: 330 }),
    );
    expect(passed.status).toBe('won');
    expect(passed.servedCount).toBeGreaterThanOrEqual(12);

    const skipped = playLevel(LEVELS[5], setup({ licensePassed: false }));
    expect(skipped.status).toBe('lost');
    expect(skipped.servedCount).toBeGreaterThanOrEqual(12);
  });

  it('Level 6: compact layout bonus raises patient patience', () => {
    const state = createGame(
      LEVELS[6],
      setup({ rentCost: 350, spawnIntervalSeconds: 12, beds: 2, patienceBonus: 8 }),
    );
    tick(state, 0);
    expect(state.patients[0]?.info.patience).toBe(28);
  });

  it('Level 6: wins 18 patients with a compact layout', () => {
    const result = playLevel(
      LEVELS[6],
      setup({ rentCost: 350, spawnIntervalSeconds: 12, beds: 2, patienceBonus: 8 }),
    );
    expect(result.status).toBe('won');
    expect(result.servedCount).toBeGreaterThanOrEqual(18);
  });

  it('Level 7: rented device pays for itself; skipping cannot win', () => {
    const rented = playLevel(
      LEVELS[7],
      setup({
        rentCost: 350,
        spawnIntervalSeconds: 12,
        beds: 2,
        deviceBonus: 20,
        deviceCost: 150,
        upfrontFees: 150,
      }),
    );
    expect(rented.status).toBe('won');

    const skipped = playLevel(
      LEVELS[7],
      setup({ rentCost: 350, spawnIntervalSeconds: 12, beds: 2 }),
    );
    expect(skipped.status).toBe('lost');
  });
});
