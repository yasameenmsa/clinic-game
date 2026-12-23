import type { ActionResult, GameState } from './state';

export const REPUTATION_LOSS_PER_LOST_PATIENT = 5;

export function isWinMet(state: GameState): boolean {
  const win = state.level.winRules;
  const avgWait =
    state.waitSampleCount > 0 ? state.waitSecondsTotal / state.waitSampleCount : 0;
  return (
    state.servedCount >= win.patientsServed &&
    state.cash >= win.minCash &&
    state.reputation >= (win.minReputation ?? 0) &&
    (win.maxRent === undefined || state.rentPaid <= win.maxRent) &&
    (!win.requireLicense || state.licensePassed) &&
    (win.maxAvgWaitSeconds === undefined || avgWait <= win.maxAvgWaitSeconds) &&
    (!win.devicePaysOff ||
      (state.deviceCostPaid > 0 && state.deviceIncomeEarned >= state.deviceCostPaid)) &&
    (win.minProfit === undefined ||
      state.cash - state.level.startingBudget >= win.minProfit) &&
    (win.maxSpendPerPatient === undefined ||
      (state.servedCount > 0 &&
        state.marketingSpent / state.servedCount <= win.maxSpendPerPatient))
  );
}

/** Immediate win check on payment, unless the level is judged at its time limit. */
export function evaluateEnd(state: GameState): void {
  if (state.status !== 'playing' || state.level.winRules.endOfLevel) {
    return;
  }
  if (isWinMet(state)) {
    state.status = 'won';
    state.finishedAtSeconds = state.elapsed;
  }
}

export function collectPayment(state: GameState, patientId: string): ActionResult {
  if (state.status !== 'playing') {
    return { ok: false, error: 'level-ended' };
  }
  const patient = state.patients.find((p) => p.info.id === patientId);
  if (!patient) {
    return { ok: false, error: 'patient-not-found' };
  }
  if (patient.status !== 'awaitingPayment') {
    return { ok: false, error: 'wrong-patient-status' };
  }

  const deviceBonus =
    state.deviceBonus > 0 &&
    state.level.suitableConditions?.includes(patient.info.condition)
      ? state.deviceBonus
      : 0;
  const price = state.sessionPrice + deviceBonus;
  if (deviceBonus > 0) {
    state.deviceIncomeEarned += deviceBonus;
  }
  state.cash += price;
  state.revenue += price;
  state.revenueBySection[patient.section ?? state.openSection] += price;
  state.servedCount += 1;
  patient.status = 'done';

  const bed = state.beds.find((b) => b.id === patient.bedId);
  if (bed) {
    bed.status = 'dirty';
    bed.patientId = null;
    bed.therapistId = null;
    bed.statusElapsed = 0;
  }

  evaluateEnd(state);
  return { ok: true };
}

export function applyCleaningCost(state: GameState): void {
  state.cash -= state.level.prices.cleaning;
  state.cleaningSpent += state.level.prices.cleaning;
}

/** Stars (prompt §7): 1 = goal met, 2 = lost ≤ threshold, 3 = lost ≤ lower threshold. */
export function starsFor(state: GameState): 0 | 1 | 2 | 3 {
  if (state.status !== 'won') {
    return 0;
  }
  if (state.lostCount <= state.level.starRules.threeStarsLostMax) {
    return 3;
  }
  if (state.lostCount <= state.level.starRules.twoStarsLostMax) {
    return 2;
  }
  return 1;
}
