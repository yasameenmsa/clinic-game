import type { ReportData } from '../logic/report';
import { formatMoney } from './format';

interface ReportProps {
  report: ReportData;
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

export default function Report({ report, onReplay, onMap }: ReportProps) {
  const starText = '★'.repeat(report.stars) + '☆'.repeat(3 - report.stars);

  return (
    <div className="overlay" role="dialog" aria-label="تقرير المستوى">
      <div className="card overlay__card report">
        <h2 className="section-title">
          {report.status === 'won' ? 'أحسنت! أكملت المستوى' : 'انتهى الوقت قبل تحقيق الهدف'}
        </h2>
        <p className="stars" aria-label={`${report.stars} من 3 نجوم`}>
          {starText}
        </p>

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

        <button type="button" className="btn btn--primary" onClick={onReplay}>
          العب مرة أخرى
        </button>
        <button type="button" className="btn btn--secondary" onClick={onMap}>
          خريطة الفصول
        </button>
      </div>
    </div>
  );
}
