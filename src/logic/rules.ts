import type { Gender, Patient, Therapist } from '../game/types';
import type { ActionResult, GameState } from './state';

type PatientIdentity = Pick<Patient, 'gender' | 'ageGroup'>;

/** Children (under 12) can be treated by any therapist, in either section. */
export function therapistCanTreat(
  therapist: Pick<Therapist, 'gender'>,
  patient: PatientIdentity,
): boolean {
  if (patient.ageGroup === 'child') {
    return true;
  }
  return therapist.gender === patient.gender;
}

export function sectionCanServe(section: Gender, patient: PatientIdentity): boolean {
  if (patient.ageGroup === 'child') {
    return true;
  }
  return section === patient.gender;
}

function fail(error: Extract<ActionResult, { ok: false }>['error']): ActionResult {
  return { ok: false, error };
}

/**
 * Assign a registered patient to a free bed with a compatible therapist.
 * In Level 1 the assigned therapist is the player (salary 0); once the session
 * starts it runs in the bed while the player handles other beds (adopted
 * interpretation validated by the Session 1 balance gate).
 */
export function assignPatientToBed(
  state: GameState,
  patientId: string,
  bedId: string,
  therapistId = 'player',
): ActionResult {
  if (state.status !== 'playing') {
    return fail('level-ended');
  }
  const patient = state.patients.find((p) => p.info.id === patientId);
  if (!patient) {
    return fail('patient-not-found');
  }
  const bed = state.beds.find((b) => b.id === bedId);
  if (!bed) {
    return fail('bed-not-found');
  }
  const therapist = state.therapists.find((t) => t.id === therapistId);
  if (!therapist) {
    return fail('therapist-not-found');
  }
  if (patient.status !== 'awaitingBed') {
    return fail('wrong-patient-status');
  }
  if (bed.status !== 'free') {
    return fail('wrong-bed-status');
  }
  if (!sectionCanServe(bed.section, patient.info)) {
    return fail('gender-section-mismatch');
  }
  if (!therapistCanTreat(therapist, patient.info)) {
    return fail('gender-therapist-mismatch');
  }

  patient.status = 'inSession';
  patient.statusElapsed = 0;
  patient.bedId = bed.id;
  patient.therapistId = therapist.id;
  patient.section = bed.section;

  bed.status = 'occupied';
  bed.patientId = patient.info.id;
  bed.therapistId = therapist.id;
  bed.statusElapsed = 0;

  return { ok: true };
}
