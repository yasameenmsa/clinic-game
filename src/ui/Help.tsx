interface HelpProps {
  onBack: () => void;
}

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: '١) سجّل المريض',
    body: 'المريض الجديد يقعد على كرسي الانتظار. انقر مكتب الاستقبال يسجّله (٢ ثانية). لو استنى أكثر من ٢٠ ثانية قبل التسجيل يغادر غاضبًا. الاستقبال يستقبل حتى ٣ مرضى.',
  },
  {
    title: '٢) ابدأ الجلسة',
    body: 'انقر سريرًا فاضيًا — يجيب أول مريض مسجّل مناسب للسرير ويبدأ جلسة علاج ١٢ ثانية. الأطفال أقل من ١٢ سنة يقدر أي معالج يعالجهم.',
  },
  {
    title: '٣) حصّل الدفع',
    body: 'بعد الجلسة يمشي المريض لنافذة المحاسبة (الاستقبال) ويظهر فوق رأسه «ينتظر الدفع…». انقر عليه أو على المكتب لتحصيل السعر، ثم يظهر «تم الدفع ✓».',
  },
  {
    title: '٤) نظّف السرير',
    body: 'السرير بعد الجلسة يصبح متسخًا ولا يستقبل مريضًا جديدًا. انقر عليه لتنظيفه (٣ ثوانٍ، −٥ جنيه فلسطيني).',
  },
];

const RULES: string[] = [
  'هدف كل مستوى مكتوب أعلى الشاشة: عدد مرضى، مبلغ، ربح، سمعة، أو متوسط انتظار.',
  'النجوم: ★ تحقيق الهدف، ★★ خسارة مريضين أو أقل، ★★★ بدون خسارة أي مريض.',
  'قبل البدء تختار في شاشة الإعداد الإيجار وعدد الأسرّة والخيارات الخاصة بالمستوى (ترخيص، جهاز، تسعير، تسويق…).',
  'اختيار جنس شخصيتك في أول دخول ثابت: أنثى تفتح القسم الوردي (النساء)، وذكر يفتح القسم الأزرق (الرجال). في المستوى الثاني+ توظيف معالج من الجنس الآخر يفتح القسم الثاني.',
  'المال دائمًا مكتوب بالكامل: «جنيه فلسطيني».',
  'التقرير في نهاية المستوى يوضح الإيرادات والتكاليف وصافي الربح والتدفق النقدي ودرسًا من قراراتك.',
];

export default function Help({ onBack }: HelpProps) {
  return (
    <main className="page">
      <div className="page__inner">
        <button type="button" className="btn btn--ghost back-btn" onClick={onBack}>
          ← رجوع
        </button>
        <h1 className="page__title">كيف تلعب؟</h1>
        <p className="page__lead">
          أنت مدير ومعالج العيادة. هدفك تحقيق هدف المستوى بأقل خسائر والحصول على ٣ نجوم.
        </p>

        <video
          className="help-video"
          src="./clinic-game-ad.mp4"
          controls
          playsInline
          preload="metadata"
          poster="./icon.svg"
        />

        <div className="card">
          <h2 className="section-title">دورة اللعب</h2>
          <ol className="help-steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <strong>{step.title}:</strong> {step.body}
              </li>
            ))}
          </ol>
        </div>

        <div className="card">
          <h2 className="section-title">قواعد مهمة</h2>
          <ul className="help-steps">
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h2 className="section-title">تحكم سريع</h2>
          <p className="page__lead">
            كل اللعب بالنقر أو اللمس: المكتب للتسجيل، السرير الفاضي لبدء الجلسة، المريض الواقف عند
            المحاسبة للتحصيل، والسرير المتسخ للتنظيف. زر «إيقاف مؤقت» أعلى الشاشة للإعدادات
            والانسحاب.
          </p>
        </div>
      </div>
    </main>
  );
}
