import { formatMoney } from './format';

interface HudProps {
  cash: number;
  timeLabel: string;
  served: number;
  servedGoal: number;
  cashGoal: number;
  reputation: number;
  timeLeftSeconds: number;
  timeTotalSeconds: number;
  onPause: () => void;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function GoalBar({ fraction, tone }: { fraction: number; tone: string }) {
  return (
    <span className="hud__bar" aria-hidden="true">
      <span
        className={`hud__bar-fill hud__bar-fill--${tone}`}
        style={{ width: `${Math.round(clamp01(fraction) * 100)}%` }}
      />
    </span>
  );
}

export default function Hud({
  cash,
  timeLabel,
  served,
  servedGoal,
  cashGoal,
  reputation,
  timeLeftSeconds,
  timeTotalSeconds,
  onPause,
}: HudProps) {
  const patientsDone = served >= servedGoal;
  const cashDone = cashGoal > 0 && cash >= cashGoal;
  return (
    <div className="hud">
      <div className="hud__goals" aria-label="أهداف المستوى">
        <div className="hud__goal">
          <span className="hud__goal-icon" aria-hidden="true">🧍</span>
          <span className="hud__goal-label">المرضى</span>
          <GoalBar fraction={servedGoal > 0 ? served / servedGoal : 0} tone="patients" />
          <span className="hud__goal-value">
            {served}/{servedGoal} {patientsDone ? '✓' : ''}
          </span>
        </div>
        <div className="hud__goal">
          <span className="hud__goal-icon" aria-hidden="true">💰</span>
          <span className="hud__goal-label">المال</span>
          {cashGoal > 0 ? (
            <>
              <GoalBar fraction={cash / cashGoal} tone="cash" />
              <span className="hud__goal-value">
                {formatMoney(cash)} / {formatMoney(cashGoal)} {cashDone ? '✓' : ''}
              </span>
            </>
          ) : (
            <span className="hud__goal-value">{formatMoney(cash)}</span>
          )}
        </div>
        <div className="hud__goal">
          <span className="hud__goal-icon" aria-hidden="true">⭐</span>
          <span className="hud__goal-label">السمعة</span>
          <GoalBar fraction={reputation / 100} tone="reputation" />
          <span className="hud__goal-value">{reputation}%</span>
        </div>
        <div className="hud__goal">
          <span className="hud__goal-icon" aria-hidden="true">⏰</span>
          <span className="hud__goal-label">الوقت</span>
          <GoalBar
            fraction={timeTotalSeconds > 0 ? timeLeftSeconds / timeTotalSeconds : 0}
            tone="time"
          />
          <span className="hud__goal-value">{timeLabel}</span>
        </div>
      </div>
      <button type="button" className="btn btn--secondary btn--small hud__pause" onClick={onPause}>
        إيقاف مؤقت
      </button>
    </div>
  );
}
