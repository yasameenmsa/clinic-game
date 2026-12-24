import type { Gender } from '../game/types';
import { starsFor } from './economy';
import type { GameState } from './state';

export interface SectionReport {
  section: Gender;
  revenue: number;
  salaries: number;
  idleSeconds: number;
}

export interface ReportGoals {
  patientsServed: number;
  minCash: number;
  minProfit?: number;
  minReputation?: number;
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
  /** Actionable tip shown after a loss (and after a win that lost patients). */
  advice: string;
  goals: ReportGoals;
}

/** One business lesson named after the player's largest measured factor. */
export function lessonFor(state: GameState): string {
  const { level } = state;

  if (state.lostCount >= 3 && state.spawnIntervalSeconds <= 10) {
    return 'الإيجار الأغلى والأسرع جاب مرضى أكثر مما بتلحق تستقبلهم، فمشي منهم ناس زعلانة. السرعة الزائدة إلها ثمن.';
  }
  if (state.beds.length >= 2 && state.cash < level.winRules.minCash) {
    return 'السرير الثاني كلّفك 200 جنيه فلسطيني بالبداية، ودخله بهالمستوى ما غطّى تكلفته. أحيانًا الأقل أرخص فعلًا.';
  }
  if (state.lostCount >= 3) {
    return 'مرضى كتير مشوا بدون علاج. راقب وقت انتظارهم عند الاستقبال — كل ثانية تأخير بتخسّرك سمعة وزبون.';
  }
  if (
    state.servedCount >= level.winRules.patientsServed &&
    state.cash >= level.winRules.minCash
  ) {
    return 'فزت باقتصاد: اخترت التكلفة المناسبة على قد حاجتك. لا أغلى مكان ولا أكتر أسرّة — الأنسب لهدفك.';
  }
  return level.lesson;
}

/** Practical next-try advice based on the weakest measured goal. */
export function adviceFor(state: GameState): string {
  const { level } = state;
  const win = level.winRules;
  const netProfit = state.cash - level.startingBudget;

  if (state.lostCount >= 3 && state.spawnIntervalSeconds <= 10) {
    return 'المكان الأسرع غلبك: المرة الجاي اختار إيجار أرخص/أبطأ، وسجّل كل مريض أول ما يوصل ووزّعه على سرير قبل ما يخلص صبره (٢٠ ثانية).';
  }
  if (state.lostCount >= 3) {
    return 'التسجيل السريع هو المفتاح: انقر مكتب الاستقبال أول ما يجي مريض، وبعدين انقر سرير فاضي على طول — وخلّي بالك ما تترك سرير متسخ.';
  }
  if (state.servedCount >= win.patientsServed && state.cash < win.minCash) {
    return 'خدمت مرضاك بس المصاريف أكلت الربح: جرّب المرة الجاي إيجار أرخص أو أسرّة أقل بالبداية، وخلّي احتياطي للتنظيف والطوارئ.';
  }
  if (state.servedCount < win.patientsServed) {
    return 'ما لحقت تخدم مرضى كفاية: قلّل الوقت الضايع — سجّل بسرعة، وزّع على الأسرّة الفاضية، ونظّف السرير المتسخ أول ما يظهر.';
  }
  if ((win.minReputation ?? 0) > 0 && state.reputation < (win.minReputation ?? 0)) {
    return 'السمعة نزلت تحت الهدف: المرضى المغادرين بياكلوا السمعة — عالج الانتظار الطويل قبل أي شي تاني.';
  }
  if (win.minProfit !== undefined && netProfit < win.minProfit) {
    return 'الربح ما وصل الهدف: راجع سعر الجلسة والمصاريف، وبلا مشتريات كبيرة من أول المرحلة — كبّر مصاريفك على قد دخلك.';
  }
  if (state.status === 'lost') {
    return 'قرّب من هدفك المرة الجاي: تابع أشرطة الأهداف فوق وركّز على أضعف مؤشر (مرضى، مال، أو وقت) من أول دقيقة.';
  }
  if (state.lostCount > 0) {
    return 'فزت، بس خسرت مرضى: لو سجّلت أسرع ووزّعت على الأسرّة أبكر بتجيب ٣ نجوم المرة الجاي.';
  }
  return '';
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
    advice: adviceFor(state),
    goals: {
      patientsServed: state.level.winRules.patientsServed,
      minCash: state.level.winRules.minCash,
      minProfit: state.level.winRules.minProfit,
      minReputation: state.level.winRules.minReputation,
    },
  };
}
