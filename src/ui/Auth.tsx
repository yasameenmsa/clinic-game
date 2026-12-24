import { useState } from 'react';
import type { Gender } from '../game/types';

interface AuthProps {
  hasAccount: boolean;
  initialGender: Gender | null;
  onCreate: (username: string, password: string, gender: Gender) => Promise<void>;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onReset: () => void;
}

export default function Auth({ hasAccount, initialGender, onCreate, onLogin, onReset }: AuthProps) {
  const [tab, setTab] = useState<'create' | 'login'>(hasAccount ? 'login' : 'create');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [gender, setGender] = useState<Gender | null>(initialGender);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  const submitCreate = async () => {
    setError(null);
    if (username.trim().length < 3) {
      setError('اسم المستخدم لازم يكون ٣ حروف على الأقل');
      return;
    }
    if (password.length < 4) {
      setError('كلمة المرور لازم تكون ٤ حروف على الأقل');
      return;
    }
    if (password !== confirm) {
      setError('كلمة المرور وتأكيدها ما بيتطابقوا');
      return;
    }
    if (!gender) {
      setError('اختار جنس شخصيتك أول شي');
      return;
    }
    setBusy(true);
    try {
      await onCreate(username.trim(), password, gender);
    } catch {
      setError('المتصفح ما بيدعم إنشاء الحساب هون — جرّب متصفح جديد');
      setBusy(false);
    }
  };

  const submitLogin = async () => {
    setError(null);
    setBusy(true);
    const ok = await onLogin(username.trim(), password);
    setBusy(false);
    if (!ok) {
      setError('اسم المستخدم أو كلمة المرور غلط');
    }
  };

  return (
    <main className="page">
      <div className="page__inner">
        <h1 className="page__title">إدارة العيادة</h1>
        <p className="page__lead">سجّل دخولك مشان تقدّمك ونجومك يضلّوا محفوظين على جهازك.</p>

        {hasAccount && (
          <div className="choice-grid">
            <button
              type="button"
              className={`choice ${tab === 'login' ? 'is-selected' : ''}`}
              onClick={() => {
                setTab('login');
                setError(null);
              }}
            >
              <span className="choice__title">تسجيل الدخول</span>
            </button>
            <button
              type="button"
              className={`choice ${tab === 'create' ? 'is-selected' : ''}`}
              onClick={() => {
                setTab('create');
                setError(null);
              }}
            >
              <span className="choice__title">حساب جديد</span>
            </button>
          </div>
        )}

        {tab === 'create' ? (
          <>
            <label className="field">
              <span>اسم المستخدم</span>
              <input
                className="field__input"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
              />
            </label>
            <label className="field">
              <span>كلمة المرور</span>
              <input
                className="field__input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>تأكيد كلمة المرور</span>
              <input
                className="field__input"
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
              />
            </label>

            <h2 className="section-title">اختار جنس شخصيتك</h2>
            <div className="choice-grid" role="radiogroup" aria-label="جنس الشخصية">
              <button
                type="button"
                role="radio"
                aria-checked={gender === 'female'}
                className={`choice choice--gender choice--women ${gender === 'female' ? 'is-selected' : ''}`}
                onClick={() => setGender('female')}
              >
                <span className="choice__title">أنثى</span>
                <span className="choice__sub">قسم النساء</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={gender === 'male'}
                className={`choice choice--gender choice--men ${gender === 'male' ? 'is-selected' : ''}`}
                onClick={() => setGender('male')}
              >
                <span className="choice__title">ذكر</span>
                <span className="choice__sub">قسم الرجال</span>
              </button>
            </div>

            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => void submitCreate()}
            >
              إنشاء الحساب وابدأ اللعب
            </button>
            {hasAccount ? (
              <p className="page__lead">
                ملاحظة: إنشاء حساب جديد هون بيستخدم نفس تقدّمك المحفوظ على الجهاز هلق، بس باسم
                وكلمة مرور جداد للدخول بعدين.
              </p>
            ) : (
              <p className="page__lead">
                أول مرة على هاد الجهاز؟ أنشئ حسابك هلق — بعد ما يصير عندك حساب محفوظ، بيظهر هون
                تبويب «تسجيل الدخول» للدخولات الجاي (ولازم تسجّل دخولك بنفس اسم المستخدم على هاد
                الجهاز تحديدًا).
              </p>
            )}
          </>
        ) : (
          <>
            <label className="field">
              <span>اسم المستخدم</span>
              <input
                className="field__input"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
              />
            </label>
            <label className="field">
              <span>كلمة المرور</span>
              <input
                className="field__input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => void submitLogin()}
            >
              تسجيل الدخول
            </button>
          </>
        )}

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        {hasAccount &&
          (confirmReset ? (
            <div className="card">
              <p className="page__lead">
                حذف الحساب رح يمسح تقدّمك ونجومك من الجهاز نهائيًا. متأكد؟
              </p>
              <div className="choice-grid">
                <button type="button" className="btn btn--secondary" onClick={onReset}>
                  أه، احذف كل شي
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setConfirmReset(false)}
                >
                  لأ، إلغاء
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirmReset(true)}
            >
              نسيت كلمة المرور؟ احذف الحساب وابدأ من الأول
            </button>
          ))}
      </div>
    </main>
  );
}
