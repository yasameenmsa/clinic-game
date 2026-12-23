import { describe, expect, it } from 'vitest';
import type { Gender, LevelDef, Patient } from '../src/game/types';
import { collectPayment } from '../src/logic/economy';
import { buildReport, lessonFor } from '../src/logic/report';
import { createGame, tick, type GameState, type PatientState } from '../src/logic/state';
import { loadSave, withLevelStars, withTutorialDone } from '../src/state/save';
import level01Json from '../src/data/levels/level-01.json';

const LEVEL = level01Json as unknown as LevelDef;

function makeGame(
  overrides: Partial<{ rentCost: number; spawn: number; beds: number; openSection: Gender }> = {},
): GameState {
  return createGame(LEVEL, {
    rentCost: overrides.rentCost ?? 300,
    spawnIntervalSeconds: overrides.spawn ?? 14,
    openSection: overrides.openSection ?? 'female',
    beds: overrides.beds ?? 1,
  });
}

function awaitingPaymentPatient(state: GameState, gender: Gender): PatientState {
  const info: Patient = {
    id: `report-${gender}`,
    name: 'اختبار',
    gender,
    ageGroup: 'adult',
    condition: 'اختبار',
    patience: 20,
    visits: 1,
    satisfaction: 80,
    paymentBehavior: 'paysOnTime',
  };
  const patient: PatientState = {
    info,
    status: 'awaitingPayment',
    statusElapsed: 0,
    waitedSeconds: 0,
    arrivedAt: 0,
    bedId: 'bed-1',
    therapistId: 'player',
    section: gender,
  };
  state.patients.push(patient);
  state.beds[0].status = 'occupied';
  state.beds[0].patientId = info.id;
  return patient;
}

describe('buildReport', () => {
  it('reconciles revenue, costs, cash, and per-section rows', () => {
    const state = makeGame();
    tick(state, 5);
    state.status = 'won';
    state.servedCount = 12;
    state.lostCount = 2;
    state.revenue = 600;
    state.revenueBySection.female = 600;
    state.cleaningSpent = 55;
    state.cash = 1045;

    const report = buildReport(state);
    expect(report.status).toBe('won');
    expect(report.stars).toBe(2);
    expect(report.netProfit).toBe(45);
    expect(report.rent + report.equipment + report.supplies).toBe(555);
    expect(report.startingBudget - 555 + report.revenue).toBe(report.cash);
    expect(report.salaries).toBe(0);
    expect(report.sections[0]).toMatchObject({
      section: 'female',
      revenue: 600,
      idleSeconds: 5,
    });
    expect(report.sections[1]).toMatchObject({ section: 'male', revenue: 0, idleSeconds: 0 });
  });

  it('attributes collected revenue to the treatment section', () => {
    const state = makeGame({ openSection: 'male' });
    const patient = awaitingPaymentPatient(state, 'male');
    expect(collectPayment(state, patient.info.id)).toEqual({ ok: true });
    expect(state.revenueBySection.male).toBe(50);
    expect(state.revenueBySection.female).toBe(0);
  });

  it('accumulates free-bed idle time per section', () => {
    const state = makeGame();
    tick(state, 5);
    expect(state.idleSecondsBySection.female).toBe(5);
    expect(state.idleSecondsBySection.male).toBe(0);
  });
});

describe('lessonFor', () => {
  it('names the fast-rent trade-off when many patients left under fast spawn', () => {
    const state = makeGame({ rentCost: 450, spawn: 10 });
    state.lostCount = 4;
    state.servedCount = 8;
    state.status = 'lost';
    expect(lessonFor(state)).toContain('السرعة');
  });

  it('names the second-bed cost when cash misses the goal with two beds', () => {
    const state = makeGame({ beds: 2 });
    state.servedCount = 12;
    state.cash = 800;
    state.status = 'lost';
    expect(lessonFor(state)).toContain('السرير الثاني');
  });

  it('credits an economical win', () => {
    const state = makeGame();
    state.servedCount = 12;
    state.cash = 1045;
    state.status = 'won';
    expect(lessonFor(state)).toContain('فزت باقتصاد');
  });
});

describe('star saving', () => {
  it('keeps the best star count per level', () => {
    let data = withLevelStars(loadSave(), 1, 2);
    expect(data.progress.stars['1']).toBe(2);
    data = withLevelStars(data, 1, 1);
    expect(data.progress.stars['1']).toBe(2);
    data = withLevelStars(data, 1, 3);
    expect(data.progress.stars['1']).toBe(3);
  });

  it('tracks tutorial completion separately from stars', () => {
    expect(loadSave().tutorialDone).toBe(false);
    expect(withTutorialDone(loadSave()).tutorialDone).toBe(true);
  });
});
