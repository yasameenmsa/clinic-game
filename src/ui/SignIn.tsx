import { useState } from 'react';
import type { Gender } from '../game/types';

interface SignInProps {
  initialGender: Gender | null;
  onSubmit: (gender: Gender) => void;
}

const OPTIONS: { gender: Gender; label: string; sectionLabel: string; className: string }[] = [
  { gender: 'female', label: 'أنثى', sectionLabel: 'قسم النساء', className: 'choice--women' },
  { gender: 'male', label: 'ذكر', sectionLabel: 'قسم الرجال', className: 'choice--men' },
];

export default function SignIn({ initialGender, onSubmit }: SignInProps) {
  const [selected, setSelected] = useState<Gender | null>(initialGender);

  return (
    <main className="page">
      <div className="page__inner">
        <h1 className="page__title">أهلين فيك بالعيادة</h1>
        <p className="page__lead">اختار شخصيتك للبدء. جنسك بيحدّد قسمك وسريرك بالمستوى الأول،</p>
        <p className="page__lead">وتوظيف معالج من الجنس الثاني بعدين بيفتح القسم الثاني.</p>

        <div className="choice-grid" role="radiogroup" aria-label="جنس الشخصية">
          {OPTIONS.map((option) => (
            <button
              key={option.gender}
              type="button"
              role="radio"
              aria-checked={selected === option.gender}
              className={`choice choice--gender ${option.className} ${
                selected === option.gender ? 'is-selected' : ''
              }`}
              onClick={() => setSelected(option.gender)}
            >
              <span className="choice__title">{option.label}</span>
              <span className="choice__sub">{option.sectionLabel}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn--primary"
          disabled={selected === null}
          onClick={() => {
            if (selected) {
              onSubmit(selected);
            }
          }}
        >
          ابدأ اللعب
        </button>
      </div>
    </main>
  );
}
