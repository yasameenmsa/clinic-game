import type { LevelDef } from '../src/game/types';
import { collectPayment } from '../src/logic/economy';
import { assignPatientToBed } from '../src/logic/rules';
import {
  createGame,
  startCleaning,
  startRegistration,
  tick,
  type GameState,
  type LevelSetup,
} from '../src/logic/state';

export interface AutoPlayResult {
  status: GameState['status'];
  servedCount: number;
  lostCount: number;
  cash: number;
  elapsedSeconds: number;
}

/**
 * Fast scripted player driving the real logic: registers arrivals instantly,
 * assigns free beds, collects payments, and cleans dirty beds every second.
 * This is an upper-bound player (perfect clicks), used for balance checks.
 */
export function playLevel(level: LevelDef, setup: LevelSetup): AutoPlayResult {
  const state = createGame(level, setup);

  for (let t = 0; t < level.timeLimit && state.status === 'playing'; t += 1) {
    for (const patient of [...state.patients]) {
      if (patient.status === 'awaitingPayment') {
        collectPayment(state, patient.info.id);
      }
    }
    for (const bed of state.beds) {
      if (bed.status === 'dirty') {
        startCleaning(state, bed.id);
      }
    }
    for (const patient of [...state.patients]) {
      if (patient.status !== 'awaitingBed') {
        continue;
      }
      for (const bed of state.beds) {
        if (bed.status !== 'free') {
          continue;
        }
        let assigned = false;
        const therapistsBySpeed = [...state.therapists].sort((a, b) => b.speed - a.speed);
        for (const therapist of therapistsBySpeed) {
          if (assignPatientToBed(state, patient.info.id, bed.id, therapist.id).ok) {
            assigned = true;
            break;
          }
        }
        if (assigned) {
          break;
        }
      }
    }
    for (const patient of [...state.patients]) {
      if (patient.status === 'arrived') {
        startRegistration(state, patient.info.id);
      }
    }
    tick(state, 1);
  }

  return {
    status: state.status,
    servedCount: state.servedCount,
    lostCount: state.lostCount,
    cash: state.cash,
    elapsedSeconds: state.elapsed,
  };
}
