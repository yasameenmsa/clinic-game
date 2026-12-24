import type { ReportData } from '../logic/report';
import { formatMoney } from './format';

interface ReportProps {
  report: ReportData;
  nextLevelId: number | null;
  onNextLevel: () => void;
  onReplay: () => void;
  onMap: () => void;
}

function formatIdle(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} ثانية`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export default function Report({
  report,
  nextLevelId,
  onNextLevel,
  onReplay,
  onMap,
}: ReportProps) {
  const starText = '★'.repeat(report.stars) + '☆'.repeat(3 - report.stars);

  return (
    <div className="overlay" role="dialog" aria-label="تقرير المستوى">
      <div className="card overlay__card report">
        <h2 className="section-title">
          {report.status === 'won' ? 'عاش! خلّصت المستوى' : 'خلص الوقت قبل ما تحقق الهدف'}
        </h2>
        <p className="stars" aria-label={`${report.stars} من 3 نجوم`}>
          {starText}
        </p>

        <div className="summary" aria-label="تحقق الأهداف">
          <span className="section-title">أهداف المستوى</span>
          <div className="summary__row">
            <span>🧍 المرضى</span>
            <span>
              {report.servedCount}/{report.goals.patientsServed}{' '}
              <span
                className={`goal-row__check ${
                  report.servedCount >= report.goals.patientsServed
                    ? 'goal-row__check--ok'
                    : 'goal-row__check--miss'
                }`}
              >
                {report.servedCount >= report.goals.patientsServed ? '✓' : '✗'}
              </span>
            </span>
          </div>
          <div className="summary__row">
            <span>💰 المال</span>
            <span>
              {formatMoney(report.cash)} / {formatMoney(report.goals.minCash)}{' '}
              <span
                className={`goal-row__check ${
                  report.cash >= report.goals.minCash
                    ? 'goal-row__check--ok'
                    : 'goal-row__check--miss'
                }`}
              >
                {report.cash >= report.goals.minCash ? '✓' : '✗'}
              </span>
            </span>
          </div>
          {report.goals.minProfit !== undefined && (
            <div className="summary__row">
              <span>📈 الربح الصافي</span>
              <span>
                {formatMoney(report.netProfit)} / {formatMoney(report.goals.minProfit)}{' '}
                <span
                  className={`goal-row__check ${
                    report.netProfit >= report.goals.minProfit
                      ? 'goal-row__check--ok'
                      : 'goal-row__check--miss'
                  }`}
                >
                  {report.netProfit >= report.goals.minProfit ? '✓' : '✗'}
                </span>
              </span>
            </div>
          )}
          {report.goals.minReputation !== undefined && (
            <div className="summary__row">
              <span>⭐ السمعة</span>
              <span>
                المطلوب {report.goals.minReputation}% فأعلى
              </span>
            </div>
          )}
        </div>

        <div className="summary">
          <div className="summary__row">
            <span>الإيرادات</span>
            <span>{formatMoney(report.revenue)}</span>
          </div>
          <div className="summary__row">
            <span>الإيجار</span>
            <span>−{formatMoney(report.rent)}</span>
          </div>
          <div className="summary__row">
            <span>الرواتب</span>
            <span>−{formatMoney(report.salaries)}</span>
          </div>
          <div className="summary__row">
            <span>المعدات (الأسرة)</span>
            <span>−{formatMoney(report.equipment)}</span>
          </div>
          {report.fees > 0 && (
            <div className="summary__row">
              <span>مدفوعات مقدمة</span>
              <span>−{formatMoney(report.fees)}</span>
            </div>
          )}
          <div className="summary__row">
            <span>المستلزمات (التنظيف)</span>
            <span>−{formatMoney(report.supplies)}</span>
          </div>
          <div className="summary__row summary__row--total">
            <span>صافي الربح</span>
            <span>{formatMoney(report.netProfit)}</span>
          </div>
          <div className="summary__row">
            <span>المرضى المعالجون</span>
            <span>{report.servedCount}</span>
          </div>
          <div className="summary__row">
            <span>غادروا دون علاج</span>
            <span>{report.lostCount}</span>
          </div>
        </div>

        <div className="summary">
          {report.sections.map((section) => (
            <div key={section.section} className="summary__row">
              <span>{section.section === 'female' ? 'قسم النساء' : 'قسم الرجال'}</span>
              <span>
                {formatMoney(section.revenue)} · خمول الأسرة {formatIdle(section.idleSeconds)}
              </span>
            </div>
          ))}
        </div>

        {report.cashflowWeeks.length > 0 && (
          <div className="summary">
            <span className="section-title">التدفق النقدي الأسبوعي</span>
            <div className="cashflow-chart">
              {report.cashflowWeeks.map((value, index) => {
                const maxAbs = Math.max(1, ...report.cashflowWeeks.map((v) => Math.abs(v)));
                return (
                  <div key={index} className="cashflow-col">
                    <div
                      className={`cashflow-bar${value < 0 ? ' cashflow-bar--neg' : ''}`}
                      style={{ height: `${Math.max(8, (Math.abs(value) / maxAbs) * 100)}%` }}
                    />
                    <span>أسبوع {index + 1}</span>
                    <span>{formatMoney(value)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="lesson-card">
          <strong>درس المستوى:</strong> {report.lesson}
        </div>

        {report.advice && (
          <div className="advice-card">
            <strong>💡 نصيحة للمرة الجاي:</strong> {report.advice}
          </div>
        )}

        {report.status === 'won' && nextLevelId !== null ? (
          <button type="button" className="btn btn--primary" onClick={onNextLevel}>
            انتقل إلى المرحلة {nextLevelId}
          </button>
        ) : report.status === 'won' ? (
          <button type="button" className="btn btn--primary" onClick={onMap}>
            خريطة الفصول
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onReplay}>
            إعادة المحاولة
          </button>
        )}
        {!(report.status === 'won' && nextLevelId === null) && (
          <button type="button" className="btn btn--secondary" onClick={onMap}>
            خريطة الفصول
          </button>
        )}
      </div>
    </div>
  );
}
