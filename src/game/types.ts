export type Gender = 'female' | 'male';

export type AgeGroup = 'child' | 'adult' | 'elderly';

export type PaymentBehavior = 'paysOnTime' | 'paysLate' | 'owes';

/** Saved player profile: the character gender chosen at sign-in. */
export interface PlayerProfile {
  gender: Gender;
}

/** Patient entity used by the game logic (prompt §3). */
export interface Patient {
  id: string;
  name: string;
  gender: Gender;
  ageGroup: AgeGroup;
  condition: string;
  /** Seconds a patient waits before leaving unhappy. */
  patience: number;
  visits: number;
  /** 0–100 */
  satisfaction: number;
  paymentBehavior: PaymentBehavior;
}

/** Therapist entity used by the game logic (prompt §3). */
export interface Therapist {
  id: string;
  name: string;
  gender: Gender;
  /** Currency (جنيه فلسطيني) charged per level, 0 for the player in Level 1. */
  salary: number;
  /** Speed multiplier, 1 = standard session length. */
  speed: number;
}

export interface LevelPrices {
  session: number;
  bed: number;
  cleaning: number;
  partition?: number;
  /** Salary charged per hired therapist per level. */
  salary?: number;
  /** Base rent for levels whose rent is negotiated instead of chosen. */
  rent?: number;
  /** Default patient spawn interval for levels without a rent choice. */
  spawnIntervalSeconds?: number;
}

export interface PatientTypeDef {
  gender: Gender | 'any';
  ageGroup: AgeGroup;
  /** Relative spawn weight (0–1 across all types). */
  weight: number;
  conditions: string[];
}

export interface LevelEventDef {
  id: string;
  type: string;
  atSeconds?: number;
  description?: string;
  /** Cash applied automatically when the event fires. */
  cashDelta?: number;
  /** Cash applied depending on the lease chosen in setup, by option id. */
  conditionalCashDelta?: Record<string, number>;
  /** Skip the cash effect (and the fired toast) when the license is complete. */
  onlyIfLicenseMissing?: boolean;
  reputationDelta?: number;
  /** If present, the event pauses the level until the player chooses. */
  choices?: ChoiceOptionDef[];
}

export interface ChoiceOptionDef {
  id: string;
  label: string;
  cost?: number;
  spawnIntervalSeconds?: number;
  beds?: number;
  openSection?: Gender;
  description?: string;
  /** Lease rent amount (for kind 'lease'; cost is then the deposit). */
  rent?: number;
  maintenance?: number;
  exitPenalty?: number;
  /** Negotiation: change to the final rent. */
  rentDelta?: number;
  /** Extra cash paid upfront for this option (e.g. advance payment). */
  upkeepCash?: number;
  /** Opens the other gender's section with a hired therapist. */
  hireOtherGender?: boolean;
  salaryCost?: number;
  sessionPrice?: number;
  patienceDelta?: number;
  spawnMultiplier?: number;
  spawnDelaySeconds?: number;
  deviceBonus?: number;
  cashDelta?: number;
  speedMultiplier?: number;
}

export interface LevelChoiceDef {
  id: string;
  kind:
    | 'rent'
    | 'section'
    | 'beds'
    | 'secondSection'
    | 'negotiate'
    | 'lease'
    | 'device'
    | 'pricing'
    | 'marketing'
    | 'budget'
    | 'license'
    | 'layout';
  title?: string;
  options: ChoiceOptionDef[];
}

export interface WinRulesDef {
  patientsServed: number;
  minCash: number;
  /** Evaluate only at the time limit instead of immediately. */
  endOfLevel?: boolean;
  /** Lose immediately if cash drops below zero. */
  neverBelowZero?: boolean;
  minReputation?: number;
  maxRent?: number;
  requireLicense?: boolean;
  maxAvgWaitSeconds?: number;
  devicePaysOff?: boolean;
  minProfit?: number;
  maxSpendPerPatient?: number;
}

export interface StarRulesDef {
  oneStar: string;
  twoStarsLostMax: number;
  threeStarsLostMax: number;
}

/** One JSON file per level (prompt §3), plus optional system data. */
export interface LevelDef {
  id: number;
  chapter: number;
  title: string;
  goal: string;
  startingBudget: number;
  /** Level length in seconds. */
  timeLimit: number;
  prices: LevelPrices;
  patientTypes: PatientTypeDef[];
  events: LevelEventDef[];
  choices: LevelChoiceDef[];
  winRules: WinRulesDef;
  starRules: StarRulesDef;
  lesson: string;
  /** Conditions that earn the device bonus in device levels. */
  suitableConditions?: string[];
}
