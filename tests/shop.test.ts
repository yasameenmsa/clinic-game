import { describe, expect, it } from 'vitest';
import type { LevelDef } from '../src/game/types';
import { conditionLabelEn } from '../src/app/session';
import { applyCleaningCost } from '../src/logic/economy';
import { adviceFor } from '../src/logic/report';
import {
  createGame,
  startRegistration,
  tick,
  type GameState,
} from '../src/logic/state';
import {
  mergeSaveData,
  walletAwardFor,
  withLevelResult,
  withPurchasedItem,
  type SaveData,
} from '../src/state/save';
import level01Json from '../src/data/levels/level-01.json';

const LEVEL = level01Json as unknown as LevelDef;

function baseSave(): SaveData {
  return {
    version: 1,
    profile: { gender: 'female' },
    settings: { sound: true },
    progress: { stars: {} },
    tutorialDone: false,
    wallet: 0,
    ownedItems: [],
  };
}

function makeGame(): GameState {
  return createGame(LEVEL, {
    rentCost: 300,
    spawnIntervalSeconds: 14,
    openSection: 'female',
    beds: 1,
  });
}

describe('permanent shop wallet', () => {
  it('awards points only when the star result improves', () => {
    expect(walletAwardFor(0, 3, 45)).toBe(225);
    expect(walletAwardFor(3, 3, 999)).toBe(0);
    expect(walletAwardFor(1, 3, 500)).toBe(120);
  });

  it('withLevelResult banks stars and points once, without farming replays', () => {
    const first = withLevelResult(baseSave(), 1, 3, 45);
    expect(first.progress.stars['1']).toBe(3);
    expect(first.wallet).toBe(225);
    const replay = withLevelResult(first, 1, 3, 500);
    expect(replay.wallet).toBe(225);
  });

  it('withPurchasedItem deducts points and refuses duplicates or overspending', () => {
    const rich: SaveData = { ...baseSave(), wallet: 300 };
    const bought = withPurchasedItem(rich, 'chairs', 200);
    expect(bought?.wallet).toBe(100);
    expect(bought?.ownedItems).toEqual(['chairs']);
    expect(withPurchasedItem(bought!, 'chairs', 200)).toBeNull();
    expect(withPurchasedItem(rich, 'device', 600)).toBeNull();
  });
});

describe('cloud save merge', () => {
  it('keeps the best stars, highest wallet, and union of purchases', () => {
    const local: SaveData = {
      ...baseSave(),
      progress: { stars: { '1': 3, '2': 1 } },
      wallet: 120,
      ownedItems: ['chairs'],
      updatedAt: 200,
    };
    const cloud: SaveData = {
      ...baseSave(),
      progress: { stars: { '1': 2, '3': 2 } },
      wallet: 450,
      ownedItems: ['device'],
      settings: { sound: false },
      updatedAt: 100,
    };
    const merged = mergeSaveData(local, cloud);
    expect(merged.progress.stars).toEqual({ '1': 3, '2': 1, '3': 2 });
    expect(merged.wallet).toBe(450);
    expect(merged.ownedItems).toEqual(expect.arrayContaining(['chairs', 'device']));
    // Local is newer, so its settings win.
    expect(merged.settings.sound).toBe(true);
    expect(merged.updatedAt).toBe(200);
  });

  it('takes profile and settings from the newer side', () => {
    const local: SaveData = { ...baseSave(), updatedAt: 10 };
    const cloud: SaveData = {
      ...baseSave(),
      profile: { gender: 'male' },
      settings: { sound: false },
      tutorialDone: true,
      updatedAt: 999,
    };
    const merged = mergeSaveData(local, cloud);
    expect(merged.profile?.gender).toBe('male');
    expect(merged.settings.sound).toBe(false);
    expect(merged.tutorialDone).toBe(true);
  });
});

describe('setup overrides from permanent items', () => {
  it('uses the overridden cleaning price', () => {
    const state = createGame(LEVEL, {
      rentCost: 300,
      spawnIntervalSeconds: 14,
      openSection: 'female',
      beds: 1,
      cleaningPrice: 3,
    });
    const before = state.cash;
    applyCleaningCost(state);
    expect(state.cash).toBe(before - 3);
    expect(state.cleaningSpent).toBe(3);
  });

  it('uses the overridden registration duration', () => {
    const state = createGame(LEVEL, {
      rentCost: 300,
      spawnIntervalSeconds: 14,
      openSection: 'female',
      beds: 1,
      registrationSeconds: 1.2,
    });
    tick(state, 0.1);
    const patient = state.patients[0];
    expect(patient?.status).toBe('arrived');
    expect(startRegistration(state, patient.info.id).ok).toBe(true);
    tick(state, 1.2);
    expect(patient.status).toBe('awaitingBed');
  });
});

describe('loss advice', () => {
  it('warns about the fast expensive rent when many patients left quickly', () => {
    const state = makeGame();
    state.lostCount = 4;
    state.spawnIntervalSeconds = 9;
    expect(adviceFor(state)).toContain('المكان الأسرع');
  });

  it('advises faster registration when patients left slowly', () => {
    const state = makeGame();
    state.lostCount = 4;
    state.spawnIntervalSeconds = 14;
    expect(adviceFor(state)).toContain('التسجيل السريع');
  });

  it('advises serving more patients when the count goal was missed', () => {
    const state = makeGame();
    state.servedCount = 3;
    expect(adviceFor(state)).toContain('ما لحقت تخدم');
  });
});

describe('English condition labels', () => {
  it('maps Arabic conditions to their English medical names', () => {
    expect(conditionLabelEn('آلام أسفل الظهر')).toBe('Low Back Pain');
    expect(conditionLabelEn('إصابة رياضية')).toBe('Sports Injury');
    expect(conditionLabelEn('ضعف التوازن')).toBe('Balance Problems');
    expect(conditionLabelEn('حالة أخرى')).toBe('حالة أخرى');
  });

  it('every level condition has an English label except itself as fallback-free data', () => {
    const conditions = new Set<string>();
    for (const type of LEVEL.patientTypes) {
      for (const condition of type.conditions) {
        conditions.add(condition);
      }
    }
    for (const condition of conditions) {
      expect(conditionLabelEn(condition)).toMatch(/^[A-Za-z ]+$/);
    }
  });
});
