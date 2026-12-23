import { formatMoney } from './format';

interface HudProps {
  cash: number;
  timeLabel: string;
  served: number;
  servedGoal: number;
  cashGoal: number;
  reputation: number;
  onPause: () => void;
}

export default function Hud({
  cash,
  timeLabel,
  served,
  servedGoal,
  cashGoal,
  reputation,
  onPause,
}: HudProps) {
  return (
    <div className="hud">
      <span className="hud__chip">المال: {formatMoney(cash)}</span>
      <span className="hud__chip">الوقت: {timeLabel}</span>
      <span className="hud__chip">
        الهدف: {served}/{servedGoal} مريض · {formatMoney(cashGoal)}
      </span>
      <span className="hud__chip">السمعة: {reputation}%</span>
      <button type="button" className="btn btn--secondary btn--small hud__pause" onClick={onPause}>
        إيقاف مؤقت
      </button>
    </div>
  );
}
