import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import type { ChoiceOptionDef, Gender, LevelDef } from '../src/game/types';
import type { LevelSetup } from '../src/logic/state';
import { playLevel } from '../tools/autoplayer';

/** Pick the strongest option per choice group for a perfect-play balance run. */
function bestOption(level: LevelDef, kind: string): ChoiceOptionDef | undefined {
  const options = level.choices
    .filter((choice) => choice.kind === kind)
    .flatMap((choice) => choice.options);
  if (options.length === 0) {
    return undefined;
  }
  switch (kind) {
    case 'rent':
      return options.reduce((best, o) => ((o.cost ?? 0) < (best.cost ?? 0) ? o : best));
    case 'lease':
      return options.reduce((best, o) => {
        const score = (x: ChoiceOptionDef) =>
          (x.rent ?? 0) + (x.cost ?? 0) + (x.maintenance ?? 0);
        return score(o) < score(best) ? o : best;
      });
    case 'beds':
      return options.reduce((best, o) => ((o.beds ?? 0) > (best.beds ?? 0) ? o : best));
    case 'secondSection':
      return options.find((o) => o.hireOtherGender) ?? options[0];
    case 'negotiate':
      return options.reduce((best, o) =>
        (o.rentDelta ?? 0) < (best.rentDelta ?? 0) ? o : best,
      );
    case 'pricing':
      return options.reduce((best, o) =>
        (o.sessionPrice ?? 0) > (best.sessionPrice ?? 0) ? o : best,
      );
    case 'device': {
      const withSpeed = options.filter((o) => (o.speedMultiplier ?? 1) > 1);
      if (withSpeed.length > 0) {
        return withSpeed.reduce((best, o) =>
          (o.speedMultiplier ?? 1) > (best.speedMultiplier ?? 1) ? o : best,
        );
      }
      const bonus = options.filter((o) => (o.deviceBonus ?? 0) > 0);
      if (bonus.length > 0) {
        return bonus.reduce((best, o) => ((o.cost ?? 0) < (best.cost ?? 0) ? o : best));
      }
      return options[0];
    }
    case 'marketing':
      return options.reduce((best, o) =>
        (o.spawnMultiplier ?? 1) < (best.spawnMultiplier ?? 1) ? o : best,
      );
    case 'budget':
      return options.reduce(
        (best, o) => (o.upkeepCash ?? 0) < (best.upkeepCash ?? 0) ? o : best,
      );
    default:
      return options[0];
  }
}

function bestSetup(level: LevelDef): LevelSetup {
  const playerGender: Gender = 'female';
  const rentOption = bestOption(level, 'rent');
  const leaseOption = bestOption(level, 'lease');
  const bedsOption = bestOption(level, 'beds');
  const secondOption = bestOption(level, 'secondSection');
  const pricingOption = bestOption(level, 'pricing');
  const deviceOption = bestOption(level, 'device');
  const marketingOption = bestOption(level, 'marketing');

  const negotiateGroups = level.choices.filter((c) => c.kind === 'negotiate');
  const negotiateDelta = negotiateGroups.reduce((sum, group) => {
    const best = group.options.reduce((a, b) =>
      (b.rentDelta ?? 0) < (a.rentDelta ?? 0) ? b : a,
    );
    return sum + (best.rentDelta ?? 0);
  }, 0);
  const negotiateFees = negotiateGroups.reduce((sum, group) => {
    const best = group.options.reduce((a, b) =>
      (b.rentDelta ?? 0) < (a.rentDelta ?? 0) ? b : a,
    );
    return sum + (best.upkeepCash ?? 0);
  }, 0);

  const licenseOptions = level.choices
    .filter((c) => c.kind === 'license')
    .flatMap((c) => c.options);
  const licenseCost = licenseOptions.reduce((sum, o) => sum + (o.cost ?? 0), 0);
  const licenseDelay = licenseOptions.reduce(
    (sum, o) => sum + (o.spawnDelaySeconds ?? 0),
    0,
  );

  const finalRent =
    leaseOption?.rent ?? rentOption?.cost ?? (level.prices.rent ?? 0) + negotiateDelta;
  const spawnIntervalSeconds =
    (leaseOption ?? rentOption)?.spawnIntervalSeconds ??
    pricingOption?.spawnIntervalSeconds ??
    level.prices.spawnIntervalSeconds ??
    14;
  const beds = bedsOption?.beds ?? 1;
  const hire = secondOption?.hireOtherGender ? secondOption : undefined;
  const deviceBonus = deviceOption?.deviceBonus ?? 0;
  const deviceCost = deviceBonus > 0 ? (deviceOption?.cost ?? 0) : 0;
  const marketingCost = marketingOption?.cost ?? 0;
  const budgetFee = bestOption(level, 'budget')?.upkeepCash ?? 0;

  const speedCandidates = [
    rentOption,
    leaseOption,
    bedsOption,
    pricingOption,
    deviceOption,
    marketingOption,
  ].filter((o): o is ChoiceOptionDef => o !== undefined && o.speedMultiplier !== undefined && o.id !== hire?.id);
  const therapistSpeed =
    speedCandidates.length > 0
      ? Math.max(...speedCandidates.map((o) => o.speedMultiplier ?? 1))
      : undefined;

  return {
    rentCost: finalRent,
    spawnIntervalSeconds,
    openSection: playerGender,
    beds,
    hireGender: hire ? 'male' : undefined,
    salariesCost: hire?.salaryCost ?? 0,
    extraEquipmentCost: (leaseOption?.cost ?? 0) + (hire?.cost ?? 0),
    upfrontFees: negotiateFees + licenseCost + deviceCost + marketingCost + budgetFee,
    leaseOptionId: leaseOption?.id,
    sessionPrice: pricingOption?.sessionPrice ?? level.prices.session,
    spawnDelaySeconds: licenseDelay,
    licensePassed: licenseOptions.length > 0,
    deviceBonus,
    deviceCost,
    marketingCost,
    spawnMultiplier: marketingOption?.spawnMultiplier ?? 1,
    spawnMultiplierDelaySeconds: marketingOption?.spawnDelaySeconds ?? 0,
    patienceBonus:
      level.choices.some((c) => c.kind === 'layout') ||
      level.choices.some((c) => c.kind === 'pricing')
        ? 8 + (pricingOption?.patienceDelta ?? 0)
        : (pricingOption?.patienceDelta ?? 0),
    therapistSpeed,
    hireSpeed: hire?.speedMultiplier,
  };
}

describe('all 100 levels', () => {
  it('has complete data for levels 1-100', () => {
    const ids = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);
    expect(ids).toHaveLength(100);
    expect(ids[0]).toBe(1);
    expect(ids[99]).toBe(100);
    for (const id of ids) {
      const level = LEVELS[id];
      if (!level) throw new Error(`missing level ${id}`);
      expect(level.id).toBe(id);
      expect(level.title.length).toBeGreaterThan(0);
      expect(level.goal.length).toBeGreaterThan(0);
      expect(level.startingBudget).toBeGreaterThan(0);
      expect(level.timeLimit).toBeGreaterThan(0);
      expect(level.lesson.length).toBeGreaterThan(0);
      expect(level.patientTypes.length).toBeGreaterThan(0);
    }
  });

  it('is winnable under perfect play with the best setup', () => {
    const failures: string[] = [];
    for (const id of Object.keys(LEVELS).map(Number).sort((a, b) => a - b)) {
      const level = LEVELS[id];
      if (!level) continue;
      const setup = bestSetup(level);
      const upfront =
        setup.rentCost +
        setup.beds * level.prices.bed +
        (setup.extraEquipmentCost ?? 0) +
        (setup.salariesCost ?? 0) +
        (setup.upfrontFees ?? 0);
      if (upfront > level.startingBudget) {
        failures.push(`L${id} ${level.title}: setup unaffordable (${upfront}>${level.startingBudget})`);
        continue;
      }
      const result = playLevel(level, setup);
      if (result.status !== 'won') {
        failures.push(
          `L${id} ${level.title}: ${result.status} served=${result.servedCount} cash=${result.cash} lost=${result.lostCount}`,
        );
      }
    }
    expect(failures).toEqual([]);
  });
});
