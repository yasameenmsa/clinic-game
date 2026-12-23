import type { Gender } from '../game/types';

interface MenuProps {
  gender: Gender;
  username: string;
  totalStars: number;
  onPlay: () => void;
  onHelp: () => void;
  onSettings: () => void;
  onLogout: () => void;
}

export default function Menu({
  gender,
  username,
  totalStars,
  onPlay,
  onHelp,
  onSettings,
  onLogout,
}: MenuProps) {
  return (
    <main className="page">
      <div className="page__inner">
        <h1 className="page__title">إدارة العيادة</h1>
        <p className="page__lead">
          شخصيتك:{' '}
          <span className="profile-chip">
            <span className={`dot ${gender === 'female' ? 'dot--women' : 'dot--men'}`} />
            {gender === 'female' ? 'أنثى — قسم النساء' : 'ذكر — قسم الرجال'}
          </span>
        </p>
        <p className="page__lead">
          المستخدم: {username || '—'} · مجموع النجوم:{' '}
          <span className="stars">{'★'.repeat(totalStars)}</span> ({totalStars})
        </p>

        <button type="button" className="btn btn--primary" onClick={onPlay}>
          ابدأ اللعب
        </button>
        <button type="button" className="btn btn--secondary" onClick={onHelp}>
          كيف تلعب؟
        </button>
        <button type="button" className="btn btn--secondary" onClick={onSettings}>
          الإعدادات
        </button>
        <button type="button" className="btn btn--ghost" onClick={onLogout}>
          تسجيل الخروج
        </button>
      </div>
    </main>
  );
}
