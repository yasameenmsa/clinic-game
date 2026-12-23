import { writeFileSync } from 'node:fs';
import type {
  ChoiceOptionDef,
  LevelChoiceDef,
  LevelDef,
  LevelEventDef,
  WinRulesDef,
} from '../src/game/types';

/**
 * Generates level data files 11-100 (chapters 2-10) plus the levels registry.
 * Levels 1-10 are hand-authored and never overwritten. Every generated level
 * is playable through the generic engine (choices in setup, scheduled
 * events, win rules) and is balance-checked by tests/levels100.test.ts.
 */

const PATIENT_TYPES = [
  { gender: 'female', ageGroup: 'adult', weight: 0.425, conditions: ['آلام أسفل الظهر', 'التهاب مفصل الركبة'] },
  { gender: 'male', ageGroup: 'adult', weight: 0.425, conditions: ['إصابة رياضية', 'آلام الرقبة'] },
  { gender: 'any', ageGroup: 'child', weight: 0.15, conditions: ['تقوس الرجلين', 'تأخر المشي'] },
] as LevelDef['patientTypes'];

const STAR_RULES = { oneStar: 'goal met', twoStarsLostMax: 2, threeStarsLostMax: 0 };

interface Ctx {
  chapter: number;
  index: number;
  id: number;
  budget: number;
  timeLimit: number;
  rentBase: number;
  spawnA: number;
  spawnB: number;
  sessionPrice: number;
  salary: number;
}

interface TopicSpec {
  title: string;
  lesson: string;
  goal?: string;
  extra?: (ctx: Ctx) => LevelChoiceDef[];
  events?: (ctx: Ctx) => LevelEventDef[];
  win?: Partial<WinRulesDef>;
  suitable?: string[];
  rentDelta?: number;
  spawnA?: number;
  spawnB?: number;
}

const ev = (id: string, at: number, delta: number, description: string): LevelEventDef => ({
  id,
  type: 'event',
  atSeconds: at,
  cashDelta: delta,
  description,
});
const repEv = (id: string, at: number, delta: number, description: string): LevelEventDef => ({
  id,
  type: 'reputation',
  atSeconds: at,
  reputationDelta: delta,
  description,
});
const cancelEv = (id: string, at: number, description: string): LevelEventDef => ({
  id,
  type: 'cancellation',
  atSeconds: at,
  description,
});

function rentChoice(base: number, spawnA: number, spawnB: number): LevelChoiceDef {
  return {
    id: 'rent',
    kind: 'rent',
    options: [
      { id: 'rent-a', label: 'المكان أ — أرخص، مرضى أقل', cost: base, spawnIntervalSeconds: spawnA },
      { id: 'rent-b', label: 'المكان ب — أغلى، مرضى أكثر', cost: base + 150, spawnIntervalSeconds: spawnB },
    ],
  };
}

function bedsChoice(maxBeds: number): LevelChoiceDef {
  const labels = ['سرير واحد', 'سريران', '3 أسرّة'];
  return {
    id: 'beds',
    kind: 'beds',
    options: Array.from({ length: maxBeds }, (_, i) => ({
      id: `beds-${i + 1}`,
      label: labels[i] ?? `${i + 1} أسرّة`,
      cost: (i + 1) * 200,
      beds: i + 1,
    })),
  };
}

function secondSectionChoice(salary: number, title = 'القسم الثاني'): LevelChoiceDef {
  return {
    id: 'second-section',
    kind: 'secondSection',
    title,
    options: [
      { id: 'closed', label: 'من غير القسم الثاني', cost: 0, description: 'مرضى الجنس الآخر هييجوا ومش هتقدر تعالجهم' },
      {
        id: 'open-second',
        label: 'افتح القسم الثاني (تقسيم + سرير + معالج)',
        cost: 300,
        salaryCost: salary,
        hireOtherGender: true,
        speedMultiplier: 1.15,
        description: `تقسيم 100 + سرير 200 + راتب معالج ${salary} جنيه فلسطيني — أنت تفضل في قسمك`,
      },
    ],
  };
}

function marketingChoice(scale = 1): LevelChoiceDef {
  const cost = (n: number) => Math.round(n * scale);
  return {
    id: 'marketing',
    kind: 'marketing',
    title: 'التسويق',
    options: [
      { id: 'flyers', label: 'مطويات', cost: cost(150), spawnMultiplier: 0.85, spawnDelaySeconds: 0, description: 'وصول فوري متواضع' },
      { id: 'social', label: 'سوشيال ميديا', cost: cost(150), spawnMultiplier: 0.7, spawnDelaySeconds: 60, description: 'بعد 60 ثانية وصول أقوى' },
      { id: 'doctor', label: 'زيارات أطباء', cost: cost(300), spawnMultiplier: 0.75, spawnDelaySeconds: 30, description: 'بعد 30 ثانية وصول ثابت' },
      { id: 'mix', label: 'خليط متوازن', cost: cost(300), spawnMultiplier: 0.65, spawnDelaySeconds: 45, description: 'بعد 45 ثانية أفضل وصول' },
    ],
  };
}

function pricingChoice(options: ChoiceOptionDef[]): LevelChoiceDef {
  return { id: 'pricing', kind: 'pricing', title: 'سعر الجلسة', options };
}

function deviceChoice(buyCost: number, rentCost: number, label = 'الجهاز'): LevelChoiceDef {
  return {
    id: 'device',
    kind: 'device',
    title: label,
    options: [
      { id: 'buy', label: `اشتري ${label}`, cost: buyCost, deviceBonus: 20, description: `+20 جنيه فلسطيني للحالات المناسبة` },
      { id: 'rent-device', label: `استأجر ${label}`, cost: rentCost, deviceBonus: 20, description: `+20 جنيه فلسطيني للحالات المناسبة` },
      { id: 'skip', label: 'استغنى عنه', cost: 0, deviceBonus: 0, description: 'من غير تكلفة ومن غير مكافأة' },
    ],
  };
}

function licenseChoice(): LevelChoiceDef {
  return {
    id: 'license',
    kind: 'license',
    title: 'قائمة الترخيص',
    options: [
      { id: 'safety', label: 'معايير السلامة', cost: 150, spawnDelaySeconds: 20, description: 'سلامة المكان والأسرة — انتظار 20 ثانية' },
      { id: 'hygiene', label: 'النظافة والتعقيم', cost: 100, spawnDelaySeconds: 15, description: 'تعقيم ونظافة يومية — انتظار 15 ثانية' },
      { id: 'records', label: 'سجلات المرضى', cost: 80, spawnDelaySeconds: 10, description: 'ملفات منظمة — انتظار 10 ثانية' },
    ],
  };
}

function layoutChoice(): LevelChoiceDef {
  return {
    id: 'layout',
    kind: 'layout',
    title: 'شبكة التخطيط (٤×٣)',
    options: [
      { id: 'place-items', label: 'وزّع العناصر', description: 'قرّب الأسرة من الاستقبال لتقليل المشي وزيادة الصبر' },
    ],
  };
}

function sessionLengthChoice(): LevelChoiceDef {
  return {
    id: 'session-length',
    kind: 'pricing',
    title: 'طول الجلسة وسرعتها',
    options: [
      { id: 'slow', label: 'جلسات طويلة مركزة', sessionPrice: 55, spawnIntervalSeconds: 16, speedMultiplier: 0.8, description: 'سرعة أقل — صبر أعلى' },
      { id: 'standard', label: 'جلسات متزنة', sessionPrice: 55, spawnIntervalSeconds: 13, speedMultiplier: 1, description: 'الوضع الحالي' },
      { id: 'fast', label: 'جلسات سريعة', sessionPrice: 55, spawnIntervalSeconds: 10, speedMultiplier: 1.3, description: 'أسرع — مرضى أكثر في وقت أقل' },
    ],
  };
}

function trainingChoice(title = 'تدريب الفريق'): LevelChoiceDef {
  return {
    id: 'training',
    kind: 'device',
    title,
    options: [
      { id: 'none', label: 'من غير تدريب', cost: 0, speedMultiplier: 1, description: 'السرعة الحالية' },
      { id: 'course', label: 'دورة تدريبية', cost: 150, speedMultiplier: 1.25, description: 'سرعة علاج أعلى بـ25%' },
      { id: 'intensive', label: 'تدريب مكثف', cost: 250, speedMultiplier: 1.45, description: 'سرعة علاج أعلى بـ45%' },
    ],
  };
}

function loanChoice(): LevelChoiceDef {
  return {
    id: 'finance',
    kind: 'budget',
    title: 'التمويل',
    options: [
      { id: 'none', label: 'من غير تمويل', cost: 0, description: 'اعتمد على رصيدك الحالي' },
      { id: 'loan', label: 'قرض توسع', upkeepCash: -1000, description: 'يضيف 1000 جنيه فلسطيني للسيولة دلوقتي' },
      { id: 'partner', label: 'شريك ممول', upkeepCash: -800, description: 'يضيف 800 جنيه فلسطيني مقابل حصة في النمو' },
    ],
  };
}

const BACK = 'آلام أسفل الظهر';
const SPORTS = 'إصابة رياضية';
const KNEE = 'التهاب مفصل الركبة';
const NECK = 'آلام الرقبة';
const CHILD = ['تقوس الرجلين', 'تأخر المشي'];

const CHAPTERS: { chapter: number; topics: TopicSpec[] }[] = [
  {
    chapter: 2,
    topics: [
      { title: 'الاستقبال', lesson: 'الاستقبال السريع أول انطباع: كل ثانية تأخير عند المكتب بتاكل من صبر المريض.' },
      { title: 'الحجز', lesson: 'مواعيد محفوظة كويس معناها سرير فاضي في وقته وزبون راضي.' },
      { title: 'طول الجلسة', lesson: 'جلست أطول بجودة أعلى ضد جلسات أكثر بسرعة — اختار على حسب مرضاك وقدرتك.', extra: () => [sessionLengthChoice()] },
      { title: 'الإلغاءات', events: () => [cancelEv('cancel-1', 90, 'مريض ألغى حجزه في آخر لحظة'), cancelEv('cancel-2', 180, 'مريض تاني ألغى ومشي')], lesson: 'الإلغاءات جزء من الشغل: اللي يلغي بسرعة يسيب مكان للي بعده.' },
      { title: 'ملف المريض', lesson: 'ملف منظم = علاج أسرع وأخطاء أقل.' },
      { title: 'الدفع', events: () => [ev('late-pay', 100, -80, 'مريض اتأخر عن الدفع واضطررت تنتظر')], lesson: 'الدفع المتأخر بيخنق السيولة حتى لو الربح كويس على الورق.' },
      { title: 'الديون', events: () => [ev('debt', 120, -120, 'ديون قديمة اتشطبت من الرصيد')], win: { neverBelowZero: true }, lesson: 'الديون المعدومة درس قاسي: حصّل بدري ووثّق كل جنيه.' },
      { title: 'الشكاوى', events: () => [repEv('complaint', 90, -10, 'شكوى من الانتظار خفضت سمعتك')], win: { minReputation: 75 }, lesson: 'شكوى واحدة متعالجتش بسرعة بتخسرك أكتر من مريض.' },
      { title: 'التقييمات', events: () => [repEv('good-review', 150, 5, 'تقييم حلو من مريض رفع سمعتك')], win: { minReputation: 80 }, lesson: 'التقييمات الحلوة رأس مال: بتجيب مرضى من غير ما تصرف جنيه تسويق.' },
      { title: 'امتحان: عشرون مريضًا', win: { patientsServed: 20 }, events: () => [ev('exam-cost', 120, -100, 'مصاريف شهر الامتحان')], lesson: 'كل مهارات الفصل الأول في امتحان واحد: استقبال وحجز ودفع وسمعة.' },
    ],
  },
  {
    chapter: 3,
    topics: [
      { title: 'الإيرادات', win: { minProfit: 300 }, lesson: 'الإيراد من غير حساب التكلفة وهم. ركّز على الصافي.' },
      { title: 'التكاليف الثابتة', events: () => [ev('fixed', 90, -180, 'إيجار ومصاريف ثابتة اتخصمت')], win: { minProfit: 300, endOfLevel: true, patientsServed: 10 }, lesson: 'الثابت بيطلع كل شهر مهما اشتغلت. خليه على قد طاقتك.' },
      { title: 'التكاليف المتغيرة', events: () => [ev('variable', 120, -120, 'مستلزمات متغيرة اتصرفت مع الشغل')], win: { minProfit: 300, endOfLevel: true, patientsServed: 10 }, lesson: 'المتغير بيزيد مع كل مريض — احسبه في سعر جلستك من الأول.' },
      { title: 'الربح', win: { minProfit: 400, endOfLevel: true, patientsServed: 10 }, lesson: 'الربح هو اللي بيتبقى بعد كل حاجة. لو مش بتعرف صافيك، مش بتعرف عيادتك.' },
      { title: 'التدفق النقدي', events: () => [ev('cf1', 120, -100, 'دفعة كبيرة طلعت'), ev('cf2', 240, 150, 'تحصيلات كبيرة دخلت')], win: { minProfit: 350, endOfLevel: true, patientsServed: 12, neverBelowZero: true }, lesson: 'الربح على الورق مش فلوس في الدرج. التدفق هو وقود الشغل اليومي.' },
      { title: 'نقطة التعادل', win: { minProfit: 250, patientsServed: 12 }, lesson: 'لازم تعرف كام مريض في الشهر بيغطوا تكاليفك — دول خط الأمان.' },
      { title: 'تكلفة الجلسة', extra: () => [pricingChoice([
        { id: 'p40', label: '40 جنيه فلسطيني', sessionPrice: 40, spawnIntervalSeconds: 9, patienceDelta: 3, description: 'رخيص — حجم أكبر' },
        { id: 'p55', label: '55 جنيه فلسطيني', sessionPrice: 55, spawnIntervalSeconds: 12, description: 'متوازن' },
        { id: 'p70', label: '70 جنيه فلسطيني', sessionPrice: 70, spawnIntervalSeconds: 15, patienceDelta: -3, description: 'غالي — هامش أعلى' },
      ])], win: { minProfit: 400, patientsServed: 12 }, lesson: 'لو متعرفش تكلفة الجلسة الحقيقية، سعرك تخمين مش تسعير.' },
      { title: 'صندوق الطوارئ', events: () => [ev('emergency', 150, -200, 'طارئ كلّفك 200 جنيه فلسطيني')], win: { neverBelowZero: true, patientsServed: 16 }, lesson: 'صندوق الطوارئ بيتحوش في الأيام الحلوة عشان الأيام الوحشة.' },
      { title: 'الضرائب', events: () => [ev('tax', 180, -180, 'ضريبة ورسوم اتخصمت')], win: { minProfit: 300, endOfLevel: true, patientsServed: 12 }, lesson: 'الضرائب مش مفاجأة لو حاسبت لها من أول جنيه.' },
      { title: 'امتحان: أزمة سيولة', events: () => [ev('crisis1', 90, -150, 'تكلفة مفاجئة'), ev('crisis2', 200, -150, 'دفعة تانية مفاجئة')], win: { neverBelowZero: true, minProfit: 200, endOfLevel: true, patientsServed: 12 }, lesson: 'في أزمة السيولة اللي بينجو هو اللي عنده احتياطي وخطة تقشف.' },
    ],
  },
  {
    chapter: 4,
    topics: [
      { title: 'الجمهور المستهدف', extra: () => [marketingChoice(1)], win: { patientsServed: 20, maxSpendPerPatient: 20 }, lesson: 'التسويق الصح بيبدأ من الجمهور الصح، مش من أكبر إعلان.' },
      { title: 'سوشيال ميديا', extra: () => [marketingChoice(1)], win: { patientsServed: 20, maxSpendPerPatient: 20 }, lesson: 'السوشيال ميديا رخيصة وسريعة، بس تأثيرها بييجي على دفعات.' },
      { title: 'إحالات الأطباء', extra: () => [marketingChoice(1.2)], win: { patientsServed: 20, maxSpendPerPatient: 20 }, lesson: 'إحالة دكتور موثوق بتساوي عشرات الإعلانات.' },
      { title: 'ميزانية التسويق', extra: () => [marketingChoice(1.2)], win: { patientsServed: 20, maxSpendPerPatient: 20 }, lesson: 'ميزانية التسويق ليها سقف: بعد نقطة معينة الجنيه الزيادة بيجيب مريض أغلى.' },
      { title: 'تكلفة اكتساب المريض', extra: () => [marketingChoice(1)], win: { patientsServed: 20, maxSpendPerPatient: 15 }, lesson: 'احسب تكلفة المريض الواحد. لو أعلى من ربح جلسته، الحملة بتخسرك.' },
      { title: 'الباقات', extra: () => [pricingChoice([
        { id: 'single', label: 'جلسة منفردة 55', sessionPrice: 55, spawnIntervalSeconds: 12, description: 'من غير التزام' },
        { id: 'pack5', label: 'باقة خمس جلسات 45', sessionPrice: 45, spawnIntervalSeconds: 9, patienceDelta: 2, description: 'رخيص — مرضى ملتزمين أكتر' },
      ])], win: { patientsServed: 18 }, lesson: 'الباقات بتصغر ربح الجلسة بس بتملا الكراسي وتلتزم المرضى.' },
      { title: 'الخصومات', extra: () => [pricingChoice([
        { id: 'full', label: 'من غير خصم 60', sessionPrice: 60, spawnIntervalSeconds: 13, description: 'سعر كامل' },
        { id: 'discount', label: 'خصم إطلاق 45', sessionPrice: 45, spawnIntervalSeconds: 9, patienceDelta: 3, description: 'رخيص — حجم أكبر' },
      ])], win: { patientsServed: 18, minProfit: 200 }, lesson: 'الخصم أداة حجم مش سياسة دائمة: قارن الربح الكلي مش سعر الجلسة.' },
      { title: 'السمعة', events: () => [repEv('rep', 120, 5, 'كلام حلو عن العيادة رفع سمعتك')], win: { patientsServed: 18, minReputation: 85 }, lesson: 'السمعة قناة تسويق مجانية — بس بتتبني ببطء وبتتخرب بسرعة.' },
      { title: 'المنافس', events: () => [repEv('competitor', 90, -5, 'المنافس الجديد شفط جزء من مرضاك')], extra: () => [pricingChoice([
        { id: 'match', label: 'نافس بالسعر 50', sessionPrice: 50, spawnIntervalSeconds: 11, description: 'سعر السوق' },
        { id: 'premium', label: 'امّيز بالجودة 70', sessionPrice: 70, spawnIntervalSeconds: 14, patienceDelta: -2, description: 'أغلى بس صورة أقوى' },
      ])], win: { patientsServed: 18 }, lesson: 'المنافس مش بيتنافس بالسعر بس. التمييز بالجودة أحيانًا أرخص من الحرب السعرية.' },
      { title: 'امتحان: الحملة', extra: () => [marketingChoice(1.3)], win: { patientsServed: 25, maxSpendPerPatient: 20 }, lesson: 'الحملة الناجحة بتتحسب بالمريض اللي دفع والربح اللي فضل، مش بعدد المشاهدات.' },
    ],
  },
  {
    chapter: 5,
    topics: [
      { title: 'السكرتير', extra: () => [trainingChoice('السكرتير والتنظيم')], win: { patientsServed: 16 }, lesson: 'سكرتير منظم بيرفع سرعة الاستقبال وبيقلل أخطاء الحجز.' },
      { title: 'أول توظيف', extra: (c) => [secondSectionChoice(c.salary)], win: { patientsServed: 16 }, lesson: 'أول معالج موظف بيفتح قسم كامل وطاقة علاجية جديدة.' },
      { title: 'المقابلات', extra: (c) => [secondSectionChoice(c.salary, 'اختار المعالج')], win: { patientsServed: 16 }, lesson: 'المعالج السريع الغالي والمعالج الأرخص البطيء: المقابلة بتحدد القيمة الحقيقية.' },
      { title: 'الرواتب', extra: (c) => [secondSectionChoice(c.salary)], win: { patientsServed: 12, minProfit: 250, endOfLevel: true }, lesson: 'الراتب التزام ثابت كل شهر. وظّف لما الطلب يغطيه فعلًا.' },
      { title: 'الورديات', extra: () => [layoutChoice()], win: { patientsServed: 18, maxAvgWaitSeconds: 20 }, lesson: 'تخطيط الورديات والمساحات بيقلل المشي ويزود صبر المرضى.' },
      { title: 'التدريب', extra: () => [trainingChoice()], win: { patientsServed: 18 }, lesson: 'التدريب استثمار في سرعة العلاج: جلسة أسرع يعني مريض إضافي كل يوم.' },
      { title: 'الحوافز', extra: () => [{
        id: 'incentive', kind: 'device' as const, title: 'حوافز الفريق',
        options: [
          { id: 'none', label: 'من غير حوافز', cost: 0, speedMultiplier: 1, description: 'الوضع الحالي' },
          { id: 'bonus', label: 'حوافز أداء', cost: 120, speedMultiplier: 1.2, description: '120 جنيه فلسطيني مقابل سرعة أعلى' },
        ],
      }], win: { patientsServed: 18 }, lesson: 'الحافز الصح بيحوّل التكلفة لسرعة، والحافز الغلط بيتحول لمصروف ثابت.' },
      { title: 'الصراع', events: () => [repEv('conflict', 120, -8, 'خلاف في الفريق أثر على الجو العام')], win: { patientsServed: 18, minReputation: 75 }, lesson: 'صراع الفريق بيظهر على وش المرضى قبل ما يظهر في الأرقام.' },
      { title: 'الاستقالة', events: () => [ev('resign', 150, -100, 'معالج استقال واضطررت تعلن وتعيد التنظيم'), repEv('resign-rep', 150, -5, 'المرضى قلقوا من تغيير المعالج')], win: { patientsServed: 18 }, lesson: 'استقالة واحدة بتورّيك هشاشة الاعتماد على شخص واحد.' },
      { title: 'امتحان: أسبوع من غيرك', win: { patientsServed: 25 }, events: () => [cancelEv('sick', 150, 'المريض تاني ألغى لغياب التنظيم')], lesson: 'العيادة اللي بتقف بغياب صاحبها لسه مش مشروع، لسه شغلانة.' },
    ],
  },
  {
    chapter: 6,
    topics: [
      { title: 'الجدولة', win: { patientsServed: 18, maxAvgWaitSeconds: 20 }, lesson: 'جدول مظبوط بيخلي السرير يستنى المريض أقل مما المريض يستنى السرير.' },
      { title: 'وقت الانتظار', win: { patientsServed: 18, maxAvgWaitSeconds: 12 }, lesson: 'وقت الانتظار هو أول حاجة بيحس بيها المريض — وآخر حاجة بتتنسى.' },
      { title: 'المخزون', events: () => [ev('stock', 100, -120, 'شراء مستلزمات ومخزون')], win: { patientsServed: 18 }, lesson: 'مخزون ناقص بيوقف الشغل، ومخزون زيادة بياكل سيولة. وازن.' },
      { title: 'الصيانة', events: () => [ev('maint', 120, -150, 'صيانة دورية للأجهزة والأسرة')], extra: () => [deviceChoice(500, 150, 'جهاز الصيانة')], win: { patientsServed: 18 }, lesson: 'الصيانة المخططة أرخص دايمًا من العطل المفاجئ.' },
      { title: 'النظافة', extra: () => [licenseChoice()], win: { patientsServed: 16, requireLicense: true }, lesson: 'النظافة مش بند ترخيص وخلاص — هي جزء من تجربة العلاج.' },
      { title: 'البروتوكولات', win: { patientsServed: 18, minReputation: 85 }, lesson: 'بروتوكول مكتوب بيخلي أي موظف يشتغل بنفس الجودة.' },
      { title: 'الأتمتة', extra: () => [deviceChoice(500, 150, 'نظام الأتمتة')], suitable: [BACK], win: { patientsServed: 18 }, lesson: 'الأتمتة بتشيل الشغل الورقي وبتسرّع الاستقبال والحجز.' },
      { title: 'الخصوصية', events: () => [repEv('privacy', 90, -10, 'تسريب معلومات مريض خفض سمعتك')], win: { patientsServed: 18, minReputation: 80 }, lesson: 'خصوصية المريض خط أحمر: سمعة واحدة بتتدمر في لحظة.' },
      { title: 'عطل جهاز', events: () => [ev('failure', 110, -180, 'عطل كبير في الجهاز كلفك إصلاح فوري')], extra: () => [deviceChoice(500, 150)], win: { patientsServed: 18 }, lesson: 'العطل بييجي دايمًا في الزحمة. احتياطي الصيانة بيفرق.' },
      { title: 'امتحان: يوم الذروة', spawnA: 8, spawnB: 7, win: { patientsServed: 30 }, lesson: 'يوم الذروة بيكشف كل ضعف في الجدولة والانتظار والطاقم.' },
    ],
  },
  {
    chapter: 7,
    topics: [
      { title: 'الالتزام بالعلاج', win: { patientsServed: 18, minReputation: 80 }, lesson: 'المريض الملتزم بيرجع وبيكمل — المتابعة جزء من العلاج مش رفاهية.' },
      { title: 'النتائج', win: { patientsServed: 18, minReputation: 85 }, lesson: 'نتائج موثقة بتفرّق بين عيادة بتبيع جلسات وعيادة بتعالج فعلًا.' },
      { title: 'الرضا', win: { patientsServed: 18, minReputation: 85 }, lesson: 'الرضا هو الجسر بين الجودة والربح المستمر.' },
      { title: 'المتابعة', events: () => [repEv('followup', 150, 5, 'مكالمة متابعة أسعدت مريضًا قديمًا')], win: { patientsServed: 18 }, lesson: 'مكالمة متابعة واحدة أرخص من حملة إعلانات كاملة.' },
      { title: 'خطأ إداري', events: () => [ev('admin', 100, -100, 'خطأ إداري كلّفك تعويضًا'), repEv('admin-rep', 100, -5, 'الخطأ الإداري وصل للمريض')], win: { patientsServed: 18 }, lesson: 'الخطأ الإداري الصغير بيكلف ثقة كبيرة. راجع قبل ما تبعت.' },
      { title: 'السلامة', extra: () => [licenseChoice()], win: { patientsServed: 16, requireLicense: true }, lesson: 'السلامة مش تكلفة: حادثة واحدة بتمسح كل اللي بنيته.' },
      { title: 'أخلاقيات البيع', win: { patientsServed: 18, minReputation: 85 }, lesson: 'بيع اللي يحتاجه المريض فعلًا. البيع الزائد بيكسب النهارده ويخسرك بكره.' },
      { title: 'الخروج في الوقت', win: { patientsServed: 18, maxAvgWaitSeconds: 15 }, lesson: 'تخرج المريض في وقته الصحيح: لا تسيبه يتعلق ولا تسرّع خروجه.' },
      { title: 'التدقيق', events: () => [repEv('audit', 130, -5, 'ملاحظات تدقيق على السجلات')], win: { patientsServed: 18, minReputation: 80 }, lesson: 'التدقيق الداخلي بيكتشف المشاكل وأنت لسه صغير على دفع تمنها.' },
      { title: 'امتحان: الربح ضد الجودة', win: { patientsServed: 15, minProfit: 400, minReputation: 85, endOfLevel: true }, lesson: 'الامتحان الحقيقي: تكسب من غير ما تبيع الجودة. الاتنين مع بعض أصعب وأقيم.' },
    ],
  },
  {
    chapter: 8,
    topics: [
      { title: 'البيلاتس', extra: () => [deviceChoice(450, 150, 'أجهزة بيلاتس')], suitable: [BACK], win: { patientsServed: 18 }, lesson: 'خدمة البيلاتس بتخدم شريحة آلام الظهر المزمنة — ركّز على الحالات المناسبة.' },
      { title: 'الرياضيون', extra: () => [deviceChoice(450, 150, 'أجهزة تأهيل رياضي')], suitable: [SPORTS], win: { patientsServed: 18 }, lesson: 'الرياضي عايز سرعة رجوع للملعب — دي ميزتك التنافسية.' },
      { title: 'الأطفال', extra: () => [deviceChoice(400, 150, 'أدوات أطفال')], suitable: CHILD, win: { patientsServed: 18 }, lesson: 'علاج الأطفال سوق مختلف: صبر الأهل جزء من خطة العلاج.' },
      { title: 'كبار السن', extra: () => [deviceChoice(400, 150, 'أجهزة كبار السن')], suitable: [KNEE], win: { patientsServed: 18 }, lesson: 'كبار السن بيقدروا إنك تبطّأ وتشرح — الوقت ده بيتحول لولاء.' },
      { title: 'الزيارات المنزلية', extra: () => [pricingChoice([
        { id: 'home', label: 'زيارة منزلية 80', sessionPrice: 80, spawnIntervalSeconds: 16, patienceDelta: -2, description: 'سعر أعلى — وقت سفر' },
        { id: 'clinic', label: 'في العيادة 55', sessionPrice: 55, spawnIntervalSeconds: 12, description: 'الوضع الحالي' },
      ])], win: { patientsServed: 18 }, lesson: 'الزيارة المنزلية أغلى لأن وقتك بيضيع في الطريق — سعّر الوقت مش الجلسة.' },
      { title: 'الجلسات الجماعية', extra: () => [pricingChoice([
        { id: 'group', label: 'جلسة جماعية 35', sessionPrice: 35, spawnIntervalSeconds: 8, patienceDelta: 3, description: 'سعر أقل — عدد أكبر' },
        { id: 'single', label: 'جلسة فردية 55', sessionPrice: 55, spawnIntervalSeconds: 12, description: 'تركيز أعلى' },
      ])], win: { patientsServed: 20 }, lesson: 'الجلسة الجماعية بتقلل السعر وبتزوّد العدد — احسبها بالساعة مش بالفرد.' },
      { title: 'العلاج عن بُعد', extra: () => [deviceChoice(350, 120, 'منصة عن بُعد')], suitable: [BACK, NECK], win: { patientsServed: 18 }, lesson: 'العن بُعد بيوسع نطاقك الجغرافي من غير إيجار جديد.' },
      { title: 'بيع المنتجات', extra: () => [deviceChoice(300, 120, 'منتجات دعم')], suitable: [BACK, KNEE, SPORTS, NECK, ...CHILD], win: { patientsServed: 18 }, lesson: 'منتج مساعد مناسب بيكمل العلاج، ومنتج غلط بيضر السمعة.' },
      { title: 'عقود شركات', extra: () => [marketingChoice(1.2)], win: { patientsServed: 20, maxSpendPerPatient: 15 }, lesson: 'عقد شركة واحد مستقر أحسن من عشر حملات عشوائية.' },
      { title: 'امتحان: مين الخدمة اللي تسيبها', extra: () => [deviceChoice(500, 150, 'الخدمة الجديدة')], suitable: [BACK], win: { patientsServed: 20, minCash: 400 }, lesson: 'مش كل خدمة تستاهل تكمل. القرار الصعب: تسيب اللي بيخسرك رغم حبك ليه.' },
    ],
  },
  {
    chapter: 9,
    topics: [
      { title: 'القرض', extra: () => [loanChoice()], win: { patientsServed: 12, minCash: 800, endOfLevel: true }, lesson: 'القرض سيولة دلوقتي والتزام بكره. خد على قد توسعك الفعلي.' },
      { title: 'الشراكة', extra: () => [loanChoice()], win: { patientsServed: 12, minCash: 800, endOfLevel: true }, lesson: 'الشريك بيدخل فلوس وخبرة — وبيشاركك في القرار والخسارة.' },
      { title: 'المكان الأكبر', rentDelta: 200, win: { patientsServed: 20 }, lesson: 'المكان الأكبر إيجار أكبر وطاقة أكبر. املأه قبل ما تنقله.' },
      { title: 'المعدات الكبيرة', extra: () => [deviceChoice(800, 250, 'الجهاز الكبير')], suitable: [BACK, SPORTS], win: { patientsServed: 12, devicePaysOff: true }, lesson: 'المعدة الكبيرة قرار رأسمالي: الاستئجار بيختبر الطلب قبل الشراء.' },
      { title: 'مؤشرات الأداء', win: { patientsServed: 14, minProfit: 400, endOfLevel: true }, lesson: 'اللي مش بيُقاس مش بيتحسن. مؤشراتك الأسبوعية هي عدادات عربيتك.' },
      { title: 'التفويض', extra: (c) => [secondSectionChoice(c.salary)], win: { patientsServed: 20 }, lesson: 'التفويض بيحرر وقتك من التشغيل عشان تبني النمو.' },
      { title: 'مدير الوردية', extra: () => [trainingChoice('مدير الوردية')], win: { patientsServed: 20 }, lesson: 'مدير وردية كفء بيخلي العيادة تشتغل وأنت مش موجود.' },
      { title: 'دراسة الجدوى', extra: () => [loanChoice()], win: { patientsServed: 12, minCash: 900, endOfLevel: true }, lesson: 'دراسة الجدوى بتحول الحماس لأرقام قبل ما تدفع جنيه.' },
      { title: 'الفرع التاني', extra: (c) => [secondSectionChoice(c.salary), marketingChoice(1)], win: { patientsServed: 22, maxSpendPerPatient: 20 }, lesson: 'الفرع التاني مش نسخة طبق الأصل: سوق ومرضى مختلفين.' },
      { title: 'امتحان: الافتتاح', events: () => [ev('opening', 60, -200, 'تكاليف افتتاح الفرع الجديد')], win: { patientsServed: 25, minCash: 800, endOfLevel: true }, lesson: 'الافتتاح الناجح بيتحضر قبل اليوم الأول بشهور.' },
    ],
  },
  {
    chapter: 10,
    topics: [
      { title: 'الفروع', extra: (c) => [secondSectionChoice(c.salary)], win: { patientsServed: 24 }, lesson: 'إدارة فروع متعددة محتاجة نظام، مش نسخ ولصق من الفرع الأول.' },
      { title: 'معايير الجودة', win: { patientsServed: 24, minReputation: 85 }, lesson: 'المعيار الموحد هو اللي بيحمي الاسم لما الفروع تكتر.' },
      { title: 'الهوية', extra: () => [marketingChoice(1.3)], win: { patientsServed: 24 }, lesson: 'الهوية القوية بتخلي المريض يختارك قبل ما يقارن السعر.' },
      { title: 'الشراء المركزي', extra: () => [deviceChoice(600, 200, 'منصة شراء مركزي')], suitable: [BACK], win: { patientsServed: 24 }, lesson: 'الشراء المركزي بيقلل تكلفة المستلزمات على الشبكة كلها.' },
      { title: 'الامتياز', extra: () => [loanChoice()], win: { patientsServed: 15, minCash: 1000, endOfLevel: true }, lesson: 'الامتياز بيبيع نظامك الجاهز — بس النظام لازم يبقى ناجح فعلًا الأول.' },
      { title: 'المستثمر', extra: () => [loanChoice()], win: { patientsServed: 15, minCash: 1200, endOfLevel: true }, lesson: 'المستثمر بيشتري نمو مش حاضر. جهّز أرقامك قبل ما تقعد معاه.' },
      { title: 'أزمة إعلامية', events: () => [repEv('media', 90, -15, 'أزمة إعلامية هزت سمعة الشبكة'), ev('media-cost', 90, -100, 'تكاليف إدارة الأزمة')], win: { patientsServed: 22, minReputation: 75 }, lesson: 'الأزمة الإعلامية بتتدار بالشفافية والسرعة، مش بالإنكار.' },
      { title: 'الركود', events: () => [ev('recession', 120, -150, 'الركود ضرب الطلب وقلل السيولة')], win: { patientsServed: 18, minProfit: 300, endOfLevel: true }, lesson: 'في الركود اللي عنده احتياطي وتكاليف مرنة هو اللي بيكمل.' },
      { title: 'خطة الخروج', win: { patientsServed: 12, minCash: 1000, endOfLevel: true }, lesson: 'الخروج المخطط بيحفظ قيمة اللي بنيته بدل ما يضيع في آخر لحظة.' },
      { title: 'التحدي الأخير', events: () => [ev('final-cost', 120, -150, 'تكلفة التحدي النهائي'), repEv('final-rep', 240, -5, 'ضغط المرحلة الأخيرة على الفريق')], win: { patientsServed: 30, minProfit: 1000, minReputation: 80 }, lesson: 'من سرير واحد لشبكة كاملة: كل درس اتعلمته بيظهر هنا. بالتوفيق يا مدير.' },
    ],
  },
];

function buildLevel(spec: TopicSpec, ctx: Ctx): LevelDef {
  const close = ctx.index === 9;
  const win: WinRulesDef = {
    patientsServed: 14 + ctx.index + ctx.chapter,
    minCash: 0,
    ...(close ? { endOfLevel: true } : {}),
    ...spec.win,
  };
  const level: LevelDef = {
    id: ctx.id,
    chapter: ctx.chapter,
    title: spec.title,
    goal: spec.goal ?? `حقّق هدف «${spec.title}» واخدم مرضاك بكفاءة.`,
    startingBudget: ctx.budget,
    timeLimit: ctx.timeLimit,
    prices: {
      session: ctx.sessionPrice,
      bed: 200,
      cleaning: 5,
      partition: 100,
      salary: ctx.salary,
      spawnIntervalSeconds: ctx.spawnA,
    },
    patientTypes: PATIENT_TYPES,
    events: spec.events ? spec.events(ctx) : [],
    choices: [
      rentChoice(ctx.rentBase + (spec.rentDelta ?? 0), spec.spawnA ?? ctx.spawnA, spec.spawnB ?? ctx.spawnB),
      bedsChoice(ctx.chapter >= 5 ? 3 : 2),
      ...(spec.extra ? spec.extra(ctx) : []),
    ],
    winRules: win,
    starRules: STAR_RULES,
    lesson: spec.lesson,
    ...(spec.suitable ? { suitableConditions: spec.suitable } : {}),
  };
  return level;
}

const dir = new URL('../src/data/levels/', import.meta.url);
const generated: LevelDef[] = [];

for (const { chapter, topics } of CHAPTERS) {
  topics.forEach((spec, index) => {
    const id = (chapter - 1) * 10 + index + 1;
    const ctx: Ctx = {
      chapter,
      index,
      id,
      budget: 1500 + (id - 11) * 50,
      timeLimit: 300 + index * 10 + chapter * 10,
      rentBase: 300 + chapter * 25,
      spawnA: Math.max(8, 15 - chapter),
      spawnB: Math.max(7, 12 - chapter),
      sessionPrice: 50 + Math.floor((id - 11) / 15) * 5,
      salary: 200 + chapter * 15,
    };
    const level = buildLevel(spec, ctx);
    const fileName = `level-${String(id).padStart(2, '0')}.json`;
    writeFileSync(new URL(fileName, dir), `${JSON.stringify(level, null, 2)}\n`, 'utf8');
    generated.push(level);
  });
}

const allIds = Array.from({ length: 100 }, (_, i) => i + 1);
const imports = allIds
  .map((id) => `import level${String(id).padStart(2, '0')}Json from './level-${String(id).padStart(2, '0')}.json';`)
  .join('\n');
const entries = allIds
  .map((id) => `  ${id}: level${String(id).padStart(2, '0')}Json as unknown as LevelDef,`)
  .join('\n');
const registry = `import type { LevelDef } from '../../game/types';\n${imports}\n\nexport const LEVELS: Record<number, LevelDef> = {\n${entries}\n};\n`;
writeFileSync(new URL('index.ts', dir), registry, 'utf8');

console.log(`Generated ${generated.length} levels (11-100) + registry of 100.`);
