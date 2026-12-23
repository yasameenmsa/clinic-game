import type { Gender } from '../game/types';
import { starsFor } from './economy';
import type { GameState } from './state';

export interface SectionReport {
  section: Gender;
  revenue: number;
  salaries: number;
  idleSeconds: number;
}

export interface ReportData {
  status: 'won' | 'lost';
  stars: number;
  cash: number;
  startingBudget: number;
  revenue: number;
  rent: number;
  salaries: number;
  equipment: number;
  fees: number;
  supplies: number;
  netProfit: number;
  servedCount: number;
  lostCount: number;
  sections: SectionReport[];
  cashflowWeeks: number[];
  lesson: string;
}

/** One business lesson named after the player's largest measured factor. */
export function lessonFor(state: GameState): string {
  const { level } = state;

  if (state.lostCount >= 3 && state.spawnIntervalSeconds <= 10) {
    return 'الإيجار الأغلى والأسرع جاب مرضى أكثر مما تلحق تستقبلهم، فمشي منهم ناس زعلانة. السرعة الزائدة لها ثمن.';
  }
  if (state.beds.length >= 2 && state.cash < level.winRules.minCash) {
    return 'السرير الثاني كلّفك 200 جنيه فلسطيني في البداية، ودخله في المستوى ده ما غطّاش تكلفته. أوقات الأقل أرخص فعلًا.';
  }
  if (state.lostCount >= 3) {
    return 'مرضى كتير غادروا من غير علاج. راقب وقت انتظارهم عند الاستقبال — كل ثانية تأخير بتخسرك سمعة وزبون.';
  }
  if (
    state.servedCount >= level.winRules.patientsServed &&
    state.cash >= level.winRules.minCash
  ) {
    return 'فزت باقتصاد: اخترت التكلفة الصح على قد احتياجك. مش أغلى مكان ولا أكتر أسرّة — الأنسب لهدفك.';
  }
  return level.lesson;
}

export function buildReport(state: GameState): ReportData {
  const salaries = state.salariesPaid;
  const sections: SectionReport[] = (['female', 'male'] as Gender[]).map((section) => ({
    section,
    revenue: state.revenueBySection[section],
    salaries: section === state.openSection ? salaries : 0,
    idleSeconds: Math.round(state.idleSecondsBySection[section]),
  }));

  return {
    status: state.status === 'won' ? 'won' : 'lost',
    stars: starsFor(state),
    cash: state.cash,
    startingBudget: state.level.startingBudget,
    revenue: state.revenue,
    rent: state.rentPaid,
    salaries,
    equipment: state.bedsCost,
    fees: state.feesPaid,
    supplies: state.cleaningSpent,
    netProfit: state.cash - state.level.startingBudget,
    servedCount: state.servedCount,
    lostCount: state.lostCount,
    sections,
    cashflowWeeks: [...state.cashflowWeeks],
    lesson: lessonFor(state),
  };
}
