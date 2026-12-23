import { describe, expect, it } from 'vitest';
import type { Gender, LevelDef, Patient, Therapist } from '../src/game/types';
import {
  collectPayment,
  starsFor,
} from '../src/logic/economy';
import { createPatient } from '../src/logic/patients';
import { assignPatientToBed, sectionCanServe, therapistCanTreat } from '../src/logic/rules';
import {
  createGame,
  startCleaning,
  startRegistration,
  tick,
  type GameState,
  type PatientState,
} from '../src/logic/state';
import level01Json from '../src/data/levels/level-01.json';

const LEVEL = level01Json as unknown as LevelDef;

function makeGame(openSection: Gender = 'female'): GameState {
  return createGame(LEVEL, {
    rentCost: 300,
    spawnIntervalSeconds: 14,
    openSection,
    beds: 1,
  });
}

function patientWith(gender: Gender, ageGroup: Patient['ageGroup']): Patient {
  return {
    id: `manual-${gender}-${ageGroup}`,
    name: 'اختبار',
    gender,
    ageGroup,
    condition: 'اختبار',
    patience: 20,
    visits: 1,
    satisfaction: 80,
    paymentBehavior: 'paysOnTime',
  };
}

function therapistWith(gender: Gender): Therapist {
  return { id: `therapist-${gender}`, name: 'اختبار', gender, salary: 100, speed: 1 };
}

function awaitingPatient(state: GameState, info: Patient): PatientState {
  const patient: PatientState = {
    info,
    status: 'awaitingBed',
    statusElapsed: 0,
    waitedSeconds: 0,
    arrivedAt: state.elapsed,
    bedId: null,
    therapistId: null,
    section: null,
  };
  state.patients.push(patient);
  return patient;
}

describe('createGame', () => {
  it('deducts rent and beds from the starting budget', () => {
    const state = makeGame();
    expect(state.cash).toBe(500);
    expect(state.rentPaid).toBe(300);
    expect(state.bedsCost).toBe(200);
    expect(state.beds).toHaveLength(1);
    expect(state.beds[0].section).toBe('female');
    expect(state.therapists[0]).toMatchObject({ id: 'player', salary: 0 });
    expect(state.status).toBe('playing');
  });

  it('rejects invalid setups', () => {
    expect(() =>
      createGame(LEVEL, { rentCost: 300, spawnIntervalSeconds: 14, openSection: 'female', beds: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      createGame(LEVEL, { rentCost: 900, spawnIntervalSeconds: 14, openSection: 'female', beds: 1 }),
    ).toThrow(RangeError);
  });
});

describe('patient factory', () => {
  it('creates determinate patients from the level types', () => {
    const first = createPatient(LEVEL, ['female'], 0, 0);
    expect(first.gender).toBe('female');
    expect(first.patience).toBe(20);
  });

  it('only spawns the opened section gender and children in Level 1', () => {
    for (const random of [0, 0.25, 0.5, 0.75, 0.99]) {
      const patient = createPatient(LEVEL, ['male'], 3, random);
      expect(patient.gender === 'male' || patient.ageGroup === 'child').toBe(true);
      expect(patient.gender).toBe('male');
    }
  });
});

describe('gender rules', () => {
  it('blocks a women therapist treating a man, and vice versa', () => {
    expect(therapistCanTreat(therapistWith('female'), patientWith('male', 'adult'))).toBe(false);
    expect(therapistCanTreat(therapistWith('male'), patientWith('female', 'adult'))).toBe(false);
    expect(therapistCanTreat(therapistWith('female'), patientWith('female', 'adult'))).toBe(true);
  });

  it('lets any therapist treat a child, in either section', () => {
    expect(therapistCanTreat(therapistWith('female'), patientWith('male', 'child'))).toBe(true);
    expect(sectionCanServe('male', patientWith('female', 'child'))).toBe(true);
    expect(sectionCanServe('female', patientWith('male', 'adult'))).toBe(false);
  });

  it('rejects a wrong-section assignment without changing state', () => {
    const state = makeGame('male');
    const patient = awaitingPatient(state, patientWith('male', 'adult'));
    state.beds.push({
      id: 'bed-female',
      section: 'female',
      status: 'free',
      patientId: null,
      therapistId: null,
      statusElapsed: 0,
    });
    const result = assignPatientToBed(state, patient.info.id, 'bed-female');
    expect(result).toEqual({ ok: false, error: 'gender-section-mismatch' });
    expect(patient.status).toBe('awaitingBed');
  });

  it('rejects a wrong-gender therapist without changing state', () => {
    const state = makeGame('male');
    const patient = awaitingPatient(state, patientWith('male', 'adult'));
    state.therapists.push(therapistWith('female'));
    const result = assignPatientToBed(state, patient.info.id, 'bed-1', 'therapist-female');
    expect(result).toEqual({ ok: false, error: 'gender-therapist-mismatch' });
    expect(patient.status).toBe('awaitingBed');
    expect(state.beds[0].status).toBe('free');
  });
});

describe('core loop', () => {
  it('serves one patient end to end', () => {
    const state = makeGame();
    tick(state, 0);
    const patient = state.patients[0];
    expect(patient.status).toBe('arrived');

    expect(startRegistration(state, patient.info.id)).toEqual({ ok: true });
    tick(state, 2);
    expect(patient.status).toBe('awaitingBed');

    expect(assignPatientToBed(state, patient.info.id, 'bed-1')).toEqual({ ok: true });
    expect(patient.status).toBe('inSession');
    expect(state.beds[0].status).toBe('occupied');

    tick(state, 12);
    expect(patient.status).toBe('awaitingPayment');

    expect(collectPayment(state, patient.info.id)).toEqual({ ok: true });
    expect(state.servedCount).toBe(1);
    expect(state.cash).toBe(550);
    expect(state.beds[0].status).toBe('dirty');

    expect(startCleaning(state, 'bed-1')).toEqual({ ok: true });
    tick(state, 3);
    expect(state.beds[0].status).toBe('free');
    expect(state.cash).toBe(545);
    expect(state.cleaningSpent).toBe(5);
  });

  it('rejects invalid actions', () => {
    const state = makeGame();
    tick(state, 0);
    const patient = state.patients[0];
    expect(startRegistration(state, 'missing')).toEqual({
      ok: false,
      error: 'patient-not-found',
    });
    expect(collectPayment(state, patient.info.id)).toEqual({
      ok: false,
      error: 'wrong-patient-status',
    });
    expect(assignPatientToBed(state, patient.info.id, 'bed-1')).toEqual({
      ok: false,
      error: 'wrong-patient-status',
    });
    expect(startCleaning(state, 'bed-1')).toEqual({
      ok: false,
      error: 'wrong-bed-status',
    });
  });

  it('loses a patient who waits more than 20s before registration', () => {
    const state = makeGame();
    tick(state, 0);
    const patient = state.patients[0];
    tick(state, 19);
    expect(patient.status).toBe('arrived');
    tick(state, 2);
    expect(patient.status).toBe('left');
    expect(state.lostCount).toBe(1);
    expect(state.reputation).toBe(95);
  });

  it('does not expire a patient once registration has started', () => {
    const state = makeGame();
    tick(state, 0);
    const patient = state.patients[0];
    tick(state, 19);
    expect(startRegistration(state, patient.info.id)).toEqual({ ok: true });
    tick(state, 2);
    expect(patient.status).toBe('awaitingBed');
    expect(state.lostCount).toBe(0);
  });
});

describe('win, lose, stars', () => {
  it('wins immediately on the payment that reaches the goal, and awards stars by lost count', () => {
    const state = makeGame();
    const patient = awaitingPatient(state, patientWith('female', 'adult'));
    patient.status = 'awaitingPayment';
    patient.bedId = 'bed-1';
    state.beds[0].status = 'occupied';
    state.beds[0].patientId = patient.info.id;
    state.servedCount = 11;
    state.lostCount = 2;
    state.cash = 920;

    expect(collectPayment(state, patient.info.id)).toEqual({ ok: true });
    expect(state.cash).toBe(970);
    expect(state.status).toBe('won');
    expect(starsFor(state)).toBe(2);
  });

  it('awards 3 stars for a lossless win and 0 while playing', () => {
    const state = makeGame();
    expect(starsFor(state)).toBe(0);
    state.status = 'won';
    state.lostCount = 0;
    expect(starsFor(state)).toBe(3);
  });

  it('loses at the time limit', () => {
    const state = makeGame();
    tick(state, LEVEL.timeLimit);
    expect(state.elapsed).toBe(LEVEL.timeLimit);
    expect(state.status).toBe('lost');
    expect(state.finishedAtSeconds).toBe(LEVEL.timeLimit);
  });
});
