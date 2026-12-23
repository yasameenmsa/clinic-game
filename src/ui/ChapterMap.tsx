import { CHAPTERS } from './chapters';
import { LEVELS } from '../data/levels';

interface ChapterMapProps {
  levelStars: Record<string, number>;
  unlockedLevels: number[];
  onSelectLevel: (levelId: number) => void;
  onBack: () => void;
}

export default function ChapterMap({
  levelStars,
  unlockedLevels,
  onSelectLevel,
  onBack,
}: ChapterMapProps) {
  return (
    <main className="page">
      <div className="page__inner">
        <button type="button" className="btn btn--ghost back-btn" onClick={onBack}>
          → القائمة
        </button>
        <h1 className="page__title">خريطة الفصول</h1>

        {CHAPTERS.map((chapter) => {
          const levelIds = Array.from({ length: 10 }, (_, i) => (chapter.id - 1) * 10 + i + 1);
          const anyUnlocked = levelIds.some((id) => unlockedLevels.includes(id));
          if (!anyUnlocked) {
            return (
              <div key={chapter.id} className="chapter-row">
                <span>
                  الفصل {chapter.id}: {chapter.title}
                </span>
                <span className="chip">مقفل</span>
              </div>
            );
          }
          return (
            <section key={chapter.id} className="card">
              <h2 className="section-title">
                الفصل {chapter.id}: {chapter.title}
              </h2>
              <div className="level-grid">
                {levelIds.map((levelId) => {
                  const level = LEVELS[levelId];
                  const stars = levelStars[String(levelId)] ?? 0;
                  const title = level?.title ?? `مستوى ${levelId}`;
                  return unlockedLevels.includes(levelId) ? (
                    <button
                      key={levelId}
                      type="button"
                      className="level-btn level-btn--open"
                      onClick={() => onSelectLevel(levelId)}
                    >
                      <span className="level-btn__num">{levelId}</span>
                      <span>{title}</span>
                      {stars > 0 && <span className="stars">{'★'.repeat(stars)}</span>}
                    </button>
                  ) : (
                    <button key={levelId} type="button" className="level-btn" disabled>
                      <span className="level-btn__num">{levelId}</span>
                      <span>{title}</span>
                      <span className="chip">مقفل</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
