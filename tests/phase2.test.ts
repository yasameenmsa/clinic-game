import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { LevelSetup } from '../src/logic/state';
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

describe('Phase 2 levels (perfect-click autoplayer)', () => {
  it('Level 2: wins with the second section opened despite the breakdown', () => {
    const result = playLevel(
      LEVELS[2],
      setup({
        hireGender: 'male',
        salariesCost: 200,
        extraEquipmentCost: 300,
      }),
    );
    expect(result.status).toBe('won');
    expect(result.servedCount).toBeGreaterThanOrEqual(15);
    expect(result.cash).toBeGreaterThanOrEqual(0);
  });

  it('Level 3: wins when negotiation brings rent to 400 or less', () => {
    // advance (-100, fee 150) + advance (-100, fee 150) + longer (-50) => rent 250
    const result = playLevel(
      LEVELS[3],
      setup({ rentCost: 250, spawnIntervalSeconds: 12, upfrontFees: 300 }),
    );
    expect(result.status).toBe('won');
    expect(result.servedCount).toBeGreaterThanOrEqual(14);
  });

  it('Level 3: loses when rent stays above 400 despite serving patients', () => {
    const result = playLevel(
      LEVELS[3],
      setup({ rentCost: 500, spawnIntervalSeconds: 12, beds: 2 }),
    );
    expect(result.status).toBe('lost');
    expect(result.servedCount).toBeGreaterThanOrEqual(14);
  });

  it('Level 4: wins at time end with the cheap lease by clearing 900', () => {
    const result = playLevel(
      LEVELS[4],
      setup({
        rentCost: 300,
        spawnIntervalSeconds: 11,
        extraEquipmentCost: 300,
        leaseOptionId: 'lease-b',
      }),
    );
    expect(result.status).toBe('won');
    expect(result.cash).toBeGreaterThanOrEqual(900);
  });
});
