import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { createGame, tick, type LevelSetup } from '../src/logic/state';
import { playLevel } from '../tools/autoplayer';

function setup(partial: Partial<LevelSetup>): LevelSetup {
  return {
    rentCost: 250,
    spawnIntervalSeconds: 14,
    openSection: 'female',
    beds: 2,
    ...partial,
  };
}

describe('Phase 4 levels (perfect-click autoplayer)', () => {
  it('Level 8: premium pricing reaches the profit goal', () => {
    const result = playLevel(
      LEVELS[8],
      setup({ sessionPrice: 70, patienceBonus: -4 }),
    );
    expect(result.status).toBe('won');
    expect(result.cash - LEVELS[8].startingBudget).toBeGreaterThanOrEqual(700);
  });

  it('Level 8: cheap pricing fills the clinic but misses the profit goal', () => {
    const result = playLevel(
      LEVELS[8],
      setup({ sessionPrice: 40, spawnIntervalSeconds: 10, patienceBonus: 4 }),
    );
    expect(result.status).toBe('lost');
  });

  it('Level 9: balanced marketing serves 20 patients under the spend cap', () => {
    const result = playLevel(
      LEVELS[9],
      setup({
        rentCost: 300,
        spawnIntervalSeconds: 12,
        marketingCost: 300,
        spawnMultiplier: 0.65,
        spawnMultiplierDelaySeconds: 45,
        upfrontFees: 300,
      }),
    );
    expect(result.status).toBe('won');
    expect(result.servedCount).toBeGreaterThanOrEqual(20);
  });

  it('Level 10: records four weekly cashflow snapshots', () => {
    const state = createGame(
      LEVELS[10],
      setup({
        rentCost: 350,
        spawnIntervalSeconds: 12,
        sessionPrice: 60,
        deviceBonus: 20,
        deviceCost: 150,
        marketingCost: 300,
        spawnMultiplier: 0.7,
        spawnMultiplierDelaySeconds: 45,
        upfrontFees: 450,
      }),
    );
    tick(state, LEVELS[10].timeLimit);
    expect(state.cashflowWeeks).toHaveLength(4);
  });

  it('Level 10: strong setup ends the month in profit', () => {
    const result = playLevel(
      LEVELS[10],
      setup({
        rentCost: 350,
        spawnIntervalSeconds: 12,
        sessionPrice: 60,
        deviceBonus: 20,
        deviceCost: 150,
        marketingCost: 300,
        spawnMultiplier: 0.7,
        spawnMultiplierDelaySeconds: 45,
        upfrontFees: 450,
      }),
    );
    expect(result.status).toBe('won');
    expect(result.cash).toBeGreaterThanOrEqual(0);
  });
});
