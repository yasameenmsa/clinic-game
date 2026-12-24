import type { Gender, LevelDef, LevelEventDef, Patient, Therapist } from '../game/types';
import {
  applyCleaningCost,
  isWinMet,
  REPUTATION_LOSS_PER_LOST_PATIENT,
} from './economy';
import { createPatient, nextRandom } from './patients';

export const REGISTER_SECONDS = 2;
export const SESSION_SECONDS = 12;
export const CLEAN_SECONDS = 3;

export type PatientStatus =
  | 'arrived'
  | 'registering'
  | 'awaitingBed'
  | 'inSession'
  | 'awaitingPayment'
  | 'done'
  | 'left';

export interface PatientState {
  info: Patient;
  status: PatientStatus;
  statusElapsed: number;
  /** Seconds spent waiting before registration started (patience applies here). */
  waitedSeconds: number;
  arrivedAt: number;
  bedId: string | null;
  therapistId: string | null;
  section: Gender | null;
}

export type BedStatus = 'free' | 'occupied' | 'dirty' | 'cleaning';

export interface BedState {
  id: string;
  section: Gender;
  status: BedStatus;
  patientId: string | null;
  therapistId: string | null;
  statusElapsed: number;
}

export type LevelStatus = 'playing' | 'won' | 'lost';

export interface LevelSetup {
  rentCost: number;
  spawnIntervalSeconds: number;
  openSection: Gender;
  beds: number;
  /** Other-gender therapist to hire, opening the second section. */
  hireGender?: Gender;
  salariesCost?: number;
  extraEquipmentCost?: number;
  upfrontFees?: number;
  leaseOptionId?: string;
  sessionPrice?: number;
  patienceBonus?: number;
  spawnDelaySeconds?: number;
  licensePassed?: boolean;
  deviceBonus?: number;
  deviceCost?: number;
  marketingCost?: number;
  spawnMultiplier?: number;
  spawnMultiplierDelaySeconds?: number;
  therapistSpeed?: number;
  hireSpeed?: number;
  /** Cleaning price override (permanent shop items); defaults to the level price. */
  cleaningPrice?: number;
  /** Registration duration override (permanent shop items); defaults to REGISTER_SECONDS. */
  registrationSeconds?: number;
}

export interface GameState {
  level: LevelDef;
  status: LevelStatus;
  elapsed: number;
  finishedAtSeconds: number | null;
  cash: number;
  reputation: number;
  servedCount: number;
  lostCount: number;
  revenue: number;
  revenueBySection: Record<Gender, number>;
  idleSecondsBySection: Record<Gender, number>;
  cleaningSpent: number;
  rentPaid: number;
  bedsCost: number;
  openSection: Gender;
  spawnSections: Gender[];
  sessionPrice: number;
  salariesPaid: number;
  feesPaid: number;
  leaseOptionId: string | null;
  nextEventIndex: number;
  firedEventIds: string[];
  lastEventDelta: number;
  pendingEvent: LevelEventDef | null;
  patienceBonus: number;
  deviceBonus: number;
  deviceCostPaid: number;
  deviceIncomeEarned: number;
  marketingSpent: number;
  licensePassed: boolean;
  spawnMultiplier: number;
  spawnMultiplierDelaySeconds: number;
  waitSecondsTotal: number;
  waitSampleCount: number;
  cashAtWeekStart: number;
  nextWeekAt: number;
  cashflowWeeks: number[];
  cleaningPrice: number;
  registrationSeconds: number;
  spawnIntervalSeconds: number;
  nextSpawnAt: number;
  nextPatientSeq: number;
  rngSeed: number;
  patients: PatientState[];
  beds: BedState[];
  therapists: Therapist[];
}

export type ActionError =
  | 'level-ended'
  | 'patient-not-found'
  | 'bed-not-found'
  | 'therapist-not-found'
  | 'wrong-patient-status'
  | 'wrong-bed-status'
  | 'gender-section-mismatch'
  | 'gender-therapist-mismatch'
  | 'no-pending-event';

export type ActionResult = { ok: true } | { ok: false; error: ActionError };

function fail(error: ActionError): ActionResult {
  return { ok: false, error };
}

export function createGame(level: LevelDef, setup: LevelSetup): GameState {
  if (!Number.isInteger(setup.beds) || setup.beds < 1) {
    throw new RangeError(`beds must be a positive integer, got ${setup.beds}`);
  }
  if (setup.spawnIntervalSeconds <= 0) {
    throw new RangeError('spawnIntervalSeconds must be positive');
  }
  const bedsCost = setup.beds * level.prices.bed + (setup.extraEquipmentCost ?? 0);
  const salariesPaid = setup.salariesCost ?? 0;
  const feesPaid = setup.upfrontFees ?? 0;
  const upfrontCost = setup.rentCost + bedsCost + salariesPaid + feesPaid;
  if (upfrontCost > level.startingBudget) {
    throw new RangeError(
      `setup cost ${upfrontCost} exceeds starting budget ${level.startingBudget}`,
    );
  }

  const beds: BedState[] = Array.from({ length: setup.beds }, (_, index) => ({
    id: `bed-${index + 1}`,
    section: setup.openSection,
    status: 'free' as BedStatus,
    patientId: null,
    therapistId: null,
    statusElapsed: 0,
  }));
  const therapists: Therapist[] = [
    {
      id: 'player',
      name: 'اللاعب',
      // The player-therapist runs their own gender section (salary 0).
      // Hired therapists keep their own fixed gender and salary.
      gender: setup.openSection,
      salary: 0,
      speed: setup.therapistSpeed ?? 1,
    },
  ];
  if (setup.hireGender) {
    beds.push({
      id: `bed-${setup.beds + 1}`,
      section: setup.hireGender,
      status: 'free',
      patientId: null,
      therapistId: null,
      statusElapsed: 0,
    });
    therapists.push({
      id: 'therapist-2',
      name: 'معالج القسم الثاني',
      gender: setup.hireGender,
      salary: salariesPaid,
      speed: setup.hireSpeed ?? 1,
    });
  }

  return {
    level,
    status: 'playing',
    elapsed: 0,
    finishedAtSeconds: null,
    cash: level.startingBudget - upfrontCost,
    reputation: 100,
    servedCount: 0,
    lostCount: 0,
    revenue: 0,
    revenueBySection: { female: 0, male: 0 },
    idleSecondsBySection: { female: 0, male: 0 },
    cleaningSpent: 0,
    rentPaid: setup.rentCost,
    bedsCost,
    openSection: setup.openSection,
    spawnSections: setup.hireGender
      ? [setup.openSection, setup.hireGender]
      : [setup.openSection],
    sessionPrice: setup.sessionPrice ?? level.prices.session,
    salariesPaid,
    feesPaid,
    leaseOptionId: setup.leaseOptionId ?? null,
    nextEventIndex: 0,
    firedEventIds: [],
    lastEventDelta: 0,
    pendingEvent: null,
    patienceBonus: setup.patienceBonus ?? 0,
    deviceBonus: setup.deviceBonus ?? 0,
    deviceCostPaid: setup.deviceCost ?? 0,
    deviceIncomeEarned: 0,
    marketingSpent: setup.marketingCost ?? 0,
    licensePassed: setup.licensePassed ?? false,
    spawnMultiplier: setup.spawnMultiplier ?? 1,
    spawnMultiplierDelaySeconds: setup.spawnMultiplierDelaySeconds ?? 0,
    waitSecondsTotal: 0,
    waitSampleCount: 0,
    cashAtWeekStart: level.startingBudget - upfrontCost,
    nextWeekAt: 120,
    cashflowWeeks: [],
    cleaningPrice: Math.max(0, setup.cleaningPrice ?? level.prices.cleaning),
    registrationSeconds:
      setup.registrationSeconds && setup.registrationSeconds > 0
        ? setup.registrationSeconds
        : REGISTER_SECONDS,
    spawnIntervalSeconds: setup.spawnIntervalSeconds,
    nextSpawnAt: setup.spawnDelaySeconds ?? 0,
    nextPatientSeq: 0,
    rngSeed: 1,
    patients: [],
    beds,
    therapists,
  };
}

function spawnDuePatients(state: GameState): void {
  while (state.nextSpawnAt <= state.elapsed && state.nextSpawnAt < state.level.timeLimit) {
    const sequence = state.nextPatientSeq;
    state.nextPatientSeq += 1;
    const info = createPatient(
      state.level,
      state.spawnSections,
      sequence,
      nextRandom(state),
    );
    info.patience = Math.max(5, info.patience + state.patienceBonus);
    state.patients.push({
      info,
      status: 'arrived',
      statusElapsed: 0,
      waitedSeconds: 0,
      arrivedAt: state.nextSpawnAt,
      bedId: null,
      therapistId: null,
      section: null,
    });
    const multiplier =
      state.elapsed >= state.spawnMultiplierDelaySeconds ? state.spawnMultiplier : 1;
    state.nextSpawnAt += state.spawnIntervalSeconds * multiplier;
  }
}

export function startRegistration(state: GameState, patientId: string): ActionResult {
  if (state.status !== 'playing') {
    return fail('level-ended');
  }
  const patient = state.patients.find((p) => p.info.id === patientId);
  if (!patient) {
    return fail('patient-not-found');
  }
  if (patient.status !== 'arrived') {
    return fail('wrong-patient-status');
  }
  patient.status = 'registering';
  patient.statusElapsed = 0;
  state.waitSecondsTotal += patient.waitedSeconds;
  state.waitSampleCount += 1;
  return { ok: true };
}

export function startCleaning(state: GameState, bedId: string): ActionResult {
  if (state.status !== 'playing') {
    return fail('level-ended');
  }
  const bed = state.beds.find((b) => b.id === bedId);
  if (!bed) {
    return fail('bed-not-found');
  }
  if (bed.status !== 'dirty') {
    return fail('wrong-bed-status');
  }
  bed.status = 'cleaning';
  bed.statusElapsed = 0;
  return { ok: true };
}

export function applyEventChoice(state: GameState, optionId: string): ActionResult {
  if (state.status !== 'playing') {
    return fail('level-ended');
  }
  const event = state.pendingEvent;
  const option = event?.choices?.find((choice) => choice.id === optionId);
  if (!event || !option) {
    return fail('no-pending-event');
  }
  if (option.cashDelta) {
    state.cash += option.cashDelta;
  }
  if (option.sessionPrice !== undefined) {
    state.sessionPrice = option.sessionPrice;
  }
  if (option.spawnIntervalSeconds !== undefined) {
    state.spawnIntervalSeconds = option.spawnIntervalSeconds;
  }
  if (option.patienceDelta) {
    state.patienceBonus += option.patienceDelta;
  }
  if (option.spawnMultiplier !== undefined) {
    state.spawnMultiplier = option.spawnMultiplier;
  }
  if (option.deviceBonus !== undefined) {
    state.deviceBonus = option.deviceBonus;
  }
  state.lastEventDelta = option.cashDelta ?? 0;
  state.pendingEvent = null;
  state.firedEventIds.push(event.id);
  return { ok: true };
}

/** Advance all timers by dtSeconds. Timed successors (awaitingBed/awaitingPayment) have no timer, so overshoot is safe to discard. */
export function tick(state: GameState, dtSeconds: number): void {
  if (dtSeconds < 0) {
    throw new RangeError(`dtSeconds must be >= 0, got ${dtSeconds}`);
  }
  if (state.status !== 'playing') {
    return;
  }

  state.elapsed = Math.min(state.level.timeLimit, state.elapsed + dtSeconds);
  spawnDuePatients(state);
  fireDueEvents(state);

  for (const patient of state.patients) {
    switch (patient.status) {
      case 'arrived':
        // Derived from arrival time so patients spawned mid-tick are not
        // charged wait time from before they arrived.
        patient.waitedSeconds = Math.max(
          patient.waitedSeconds,
          state.elapsed - patient.arrivedAt,
        );
        patient.statusElapsed = patient.waitedSeconds;
        if (patient.waitedSeconds > patient.info.patience) {
          patient.status = 'left';
          patient.statusElapsed = 0;
          state.lostCount += 1;
          state.reputation = Math.max(
            0,
            state.reputation - REPUTATION_LOSS_PER_LOST_PATIENT,
          );
        }
        break;
      case 'registering':
        patient.statusElapsed += dtSeconds;
        if (patient.statusElapsed >= state.registrationSeconds) {
          patient.status = 'awaitingBed';
          patient.statusElapsed = 0;
        }
        break;
      case 'inSession': {
        patient.statusElapsed += dtSeconds;
        const therapist = state.therapists.find((t) => t.id === patient.therapistId);
        const duration = SESSION_SECONDS / (therapist?.speed ?? 1);
        if (patient.statusElapsed >= duration) {
          patient.status = 'awaitingPayment';
          patient.statusElapsed = 0;
        }
        break;
      }
      default:
        break;
    }
  }

  for (const bed of state.beds) {
    if (bed.status !== 'cleaning') {
      continue;
    }
    bed.statusElapsed += dtSeconds;
    if (bed.statusElapsed >= CLEAN_SECONDS) {
      bed.status = 'free';
      bed.patientId = null;
      bed.therapistId = null;
      bed.statusElapsed = 0;
      applyCleaningCost(state);
    }
  }

  for (const bed of state.beds) {
    if (bed.status === 'free') {
      state.idleSecondsBySection[bed.section] += dtSeconds;
    }
  }

  while (state.elapsed >= state.nextWeekAt && state.nextWeekAt <= state.level.timeLimit) {
    state.cashflowWeeks.push(state.cash - state.cashAtWeekStart);
    state.cashAtWeekStart = state.cash;
    state.nextWeekAt += 120;
  }

  if (
    state.status === 'playing' &&
    state.level.winRules.neverBelowZero &&
    state.cash < 0
  ) {
    state.status = 'lost';
    state.finishedAtSeconds = state.elapsed;
  } else if (state.elapsed >= state.level.timeLimit && state.status === 'playing') {
    state.status =
      state.level.winRules.endOfLevel && isWinMet(state) ? 'won' : 'lost';
    state.finishedAtSeconds = state.level.timeLimit;
  }
}

function fireDueEvents(state: GameState): void {
  while (state.nextEventIndex < state.level.events.length) {
    const event = state.level.events[state.nextEventIndex];
    if (!event || event.atSeconds === undefined || state.elapsed < event.atSeconds) {
      break;
    }
    state.nextEventIndex += 1;
    if (event.onlyIfLicenseMissing && state.licensePassed) {
      continue;
    }
    if (event.choices && event.choices.length > 0) {
      state.pendingEvent = event;
      state.lastEventDelta = 0;
      break;
    }
    const delta =
      event.conditionalCashDelta?.[state.leaseOptionId ?? ''] ?? event.cashDelta ?? 0;
    state.cash += delta;
    if (event.reputationDelta) {
      state.reputation = Math.max(
        0,
        Math.min(100, state.reputation + event.reputationDelta),
      );
    }
    if (event.type === 'cancellation') {
      const cancelled = state.patients.find((p) => p.status === 'arrived');
      if (cancelled) {
        cancelled.status = 'left';
        cancelled.statusElapsed = 0;
        state.lostCount += 1;
        state.reputation = Math.max(
          0,
          state.reputation - REPUTATION_LOSS_PER_LOST_PATIENT,
        );
      }
    }
    state.lastEventDelta = delta;
    state.firedEventIds.push(event.id);
  }
}
