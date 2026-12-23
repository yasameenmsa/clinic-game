import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/game/types';
import { createGame, tick, type LevelSetup } from '../src/logic/state';
import { playLevel } from '../tools/autoplayer';
import level01Json from '../src/data/levels/level-01.json';

const LEVEL = level01Json as unknown as LevelDef;

function setupFor(rentId: string, beds: number): LevelSetup {
  const rent = LEVEL.choices
    .find((choice) => choice.kind === 'rent')
    ?.options.find((option) => option.id === rentId);
  if (!rent) {
    throw new Error(`unknown rent option ${rentId}`);
  }
  return {
    rentCost: rent.cost ?? 0,
    spawnIntervalSeconds: rent.spawnIntervalSeconds ?? 14,
    openSection: 'female',
    beds,
  };
}

describe('Level 1 balance (perfect-click autoplayer)', () => {
  it('wins with the economical setup at the expected cash', () => {
    const result = playLevel(LEVEL, setupFor('rent-a', 1));
    expect(result.status).toBe('won');
    expect(result.cash).toBe(1045);
  });

  it('wins with the expensive setup by a small margin', () => {
    const result = playLevel(LEVEL, setupFor('rent-b', 2));
    expect(result.status).toBe('won');
    expect(result.cash).toBe(965);
  });

  it('loses when the player does nothing', () => {
    const state = createGame(LEVEL, setupFor('rent-a', 1));
    tick(state, LEVEL.timeLimit);
    expect(state.status).toBe('lost');
    expect(state.servedCount).toBe(0);
  });
});
