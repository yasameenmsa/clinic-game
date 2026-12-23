import type {
  AgeGroup,
  Gender,
  LevelDef,
  Patient,
  PatientTypeDef,
} from '../game/types';

export const DEFAULT_PATIENT_PATIENCE_SECONDS = 20;

const FEMALE_NAMES = ['مريم', 'هالة', 'رنا', 'دينا', 'سلمى', 'نور', 'ليان', 'جودي'];
const MALE_NAMES = ['أحمد', 'يوسف', 'عمر', 'خالد', 'سامي', 'طارق', 'بلال', 'حسن'];
const CHILD_NAMES = ['ليان', 'كرم', 'تالا', 'زين', 'ميرا', 'آدم', 'راما', 'ياسمين'];

/** Deterministic mulberry32 step; stored on game state so tests are reproducible. */
export function nextRandom(state: { rngSeed: number }): number {
  state.rngSeed = (state.rngSeed + 0x6d2b79f5) >>> 0;
  let t = state.rngSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Patient types that can arrive: the spawned sections' genders plus children. */
export function eligiblePatientTypes(
  level: LevelDef,
  spawnSections: Gender[],
): PatientTypeDef[] {
  return level.patientTypes.filter(
    (type) => type.gender === 'any' || spawnSections.includes(type.gender as Gender),
  );
}

export function pickPatientType(types: PatientTypeDef[], random: number): PatientTypeDef {
  const total = types.reduce((sum, type) => sum + type.weight, 0);
  if (total <= 0) {
    throw new Error('pickPatientType: total weight must be positive');
  }
  let cursor = random * total;
  for (const type of types) {
    cursor -= type.weight;
    if (cursor < 0) {
      return type;
    }
  }
  return types[types.length - 1];
}

export function createPatient(
  level: LevelDef,
  spawnSections: Gender[],
  sequence: number,
  random: number,
): Patient {
  const type = pickPatientType(eligiblePatientTypes(level, spawnSections), random);
  const ageGroup: AgeGroup = type.ageGroup;
  const gender: Gender =
    type.gender === 'any' ? (spawnSections[0] ?? 'female') : type.gender;
  const pool =
    ageGroup === 'child'
      ? CHILD_NAMES
      : gender === 'female'
        ? FEMALE_NAMES
        : MALE_NAMES;
  const condition =
    type.conditions.length > 0
      ? type.conditions[sequence % type.conditions.length]
      : 'فحص عام';

  return {
    id: `patient-${sequence + 1}`,
    name: pool[sequence % pool.length],
    gender,
    ageGroup,
    condition,
    patience: DEFAULT_PATIENT_PATIENCE_SECONDS,
    visits: 1,
    satisfaction: 80,
    paymentBehavior: 'paysOnTime',
  };
}
